import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import type { CrmDatabase, Lead, ModuleKey, RoleKey } from './src/types';
import {
  calculateDashboardMetrics,
  calculateQuotationTotals,
  computeAgentPerformance,
  findDuplicateLeads,
  buildCsv,
  screenIndiaMartEnquiry,
  checkCorporateRateLock,
  getDivisionTerms,
  getQuoteDivision,
  inferDivisionFromText,
} from './src/lib/crmLogic.ts';
import { appendAudit, genId, loadDb, saveDb } from './server/store.ts';
import { createSeedDatabase } from './server/seedData.ts';
import {
  runSpartanAssistant,
  synthesizeSpartanVoice,
  transcribeAndAnalyzeAudio,
} from './server/ai.ts';

const PORT = Number(process.env.PORT) || 3000;

function getActor(req: express.Request, db: CrmDatabase): { actorId: string; actorName: string; role: RoleKey } {
  const actorId = String(req.headers['x-spartan-actor-id'] || req.body?.actorId || 'emp-mgmt');
  const emp = db.employees.find((e) => e.id === actorId);
  const role = (String(req.headers['x-spartan-role'] || emp?.role || 'management') as RoleKey);
  return {
    actorId: emp?.id ?? 'emp-mgmt',
    actorName: emp?.name ?? 'Vikramaditya Menon',
    role,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Initialize DB lazily on first call / boot
  loadDb();

  // --- Bootstrap / Full State ---
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', hasAiProviderKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.get('/api/bootstrap', (req, res) => {
    const db = loadDb();
    res.json({
      ...db,
      metrics: calculateDashboardMetrics(db),
      agentPerformance: computeAgentPerformance(db),
      hasAiProviderKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/metrics', (req, res) => {
    const db = loadDb();
    const metrics = calculateDashboardMetrics(db, {
      branchId: String(req.query.branchId || 'all'),
      region: String(req.query.region || 'all'),
      monthKey: String(req.query.monthKey || '2026-12'),
      productId: String(req.query.productId || 'all'),
    });
    res.json({ metrics, agentPerformance: computeAgentPerformance(db) });
  });

const dashboardLayoutsFile = path.join(process.cwd(), 'data', 'dashboard_layouts.json');
  const readDashboardLayouts = (): Record<string, any> => {
    try {
      if (!fs.existsSync(dashboardLayoutsFile)) return {};
      const parsed = JSON.parse(fs.readFileSync(dashboardLayoutsFile, 'utf-8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  };

  app.get('/api/dashboard-layout', (req, res) => {
    const db = loadDb();
    const actorId = String(req.headers['x-spartan-actor-id'] || '');
    if (!db.employees.some(employee => employee.id === actorId)) {
      return res.status(403).json({ error: 'A valid CRM employee context is required.' });
    }
    const layouts = readDashboardLayouts();
    res.json({ layout: layouts[actorId] ?? null });
  });

  app.put('/api/dashboard-layout', (req, res) => {
    const db = loadDb();
    const actorId = String(req.headers['x-spartan-actor-id'] || '');
    if (!db.employees.some(employee => employee.id === actorId)) {
      return res.status(403).json({ error: 'A valid CRM employee context is required.' });
    }
    const incoming = req.body?.layout;
    const allowed = new Set(['kpis', 'pipeline', 'revenue', 'followups', 'recent-leads', 'leaderboard', 'agenda', 'executive']);
    if (!incoming || incoming.version !== 1 || !Array.isArray(incoming.widgets) || incoming.widgets.length > 8) {
      return res.status(400).json({ error: 'Invalid dashboard layout.' });
    }
    const seen = new Set<string>();
    const widgets = [];
    for (const widget of incoming.widgets) {
      if (!widget || !allowed.has(widget.id) || seen.has(widget.id) ||
          !Number.isInteger(widget.w) || widget.w < 3 || widget.w > 12 ||
          !Number.isInteger(widget.h) || widget.h < 1 || widget.h > 3) {
        return res.status(400).json({ error: 'Invalid dashboard widget configuration.' });
      }
      seen.add(widget.id);
      widgets.push({ id: widget.id, w: widget.w, h: widget.h });
    }
    const layouts = readDashboardLayouts();
    layouts[actorId] = { version: 1, widgets };
    fs.mkdirSync(path.dirname(dashboardLayoutsFile), { recursive: true });
    const tempFile = dashboardLayoutsFile + '.tmp';
    fs.writeFileSync(tempFile, JSON.stringify(layouts, null, 2), 'utf-8');
    fs.renameSync(tempFile, dashboardLayoutsFile);
    res.json({ ok: true });
  });

  // --- Leads ---
  app.post('/api/leads', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { companyName, contactName, phone, email, city, branchId, region, source, priority, temperature, productIds, estimatedValueInr, requirementSummary, assignedAgentId } = req.body ?? {};

    if (!companyName?.trim() || !contactName?.trim() || !phone?.trim()) {
      return res.status(400).json({ error: 'Company name, contact person, and phone number are required.' });
    }

    const dupes = findDuplicateLeads(db.leads, { phone, email, companyName });
    const allowDuplicate = Boolean(req.body?.allowDuplicate);
    if (dupes.length > 0 && !allowDuplicate) {
      return res.status(409).json({
        error: `Potential duplicate found: ${dupes[0].companyName} (${dupes[0].phone}).`,
        duplicates: dupes.map((d) => ({ id: d.id, companyName: d.companyName, phone: d.phone, email: d.email })),
      });
    }

    const branch = db.branches.find((b) => b.id === branchId) ?? db.branches[0];
    const lead: Lead = {
      id: genId('lead'),
      companyName: companyName.trim(),
      contactName: contactName.trim(),
      phone: phone.trim(),
      email: String(email ?? '').trim(),
      city: String(city ?? branch.city).trim(),
      branchId: branch.id,
      region: region || branch.region,
      source: source || 'Manual',
      priority: priority || 'Normal',
      temperature: temperature || 'Warm',
      aiScore: temperature === 'Hot' ? 'High Intent' : temperature === 'Cold' ? 'Low Intent' : 'Medium Intent',
      aiScoreReason: 'Initial classification from enquiry temperature; updates automatically as calls are analyzed.',
      status: 'New',
      assignedAgentId: assignedAgentId || (actor.role === 'sales_executive' ? actor.actorId : 'emp-amit'),
      productIds: Array.isArray(productIds) ? productIds : [],
      estimatedValueInr: Number(estimatedValueInr) || 0,
      requirementSummary: String(requirementSummary ?? '').trim() || 'Machinery enquiry logged manually.',
      nextFollowUpDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
      division: req.body?.division || inferDivisionFromText(String(requirementSummary ?? '')),
      divisionDetails: req.body?.divisionDetails,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    db.leads.unshift(lead);
    db.activities.unshift({
      id: genId('act'),
      entityType: 'lead',
      entityId: lead.id,
      type: 'Note',
      summary: `New ${lead.source} lead created for ${lead.companyName}.`,
      authorId: actor.actorId,
      timestamp: new Date().toISOString(),
    });
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_LEAD',
      module: 'leads',
      target: lead.id,
      details: `Created lead ${lead.companyName} (${lead.source}).`,
    });
    saveDb(db);
    res.status(201).json({ lead });
  });

  // --- AI IndiaMART Junk Filter ---
  app.post('/api/leads/indiamart/screen', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { companyName, contactName, phone, city, message } = req.body ?? {};
    if (!companyName?.trim() || !message?.trim()) {
      return res.status(400).json({ error: 'Company/sender name and enquiry message are required.' });
    }
    const screening = screenIndiaMartEnquiry({
      companyName: String(companyName),
      contactName: String(contactName ?? 'IndiaMART Buyer'),
      phone: String(phone ?? ''),
      message: String(message),
    });

    if (!db.quarantinedLeads) db.quarantinedLeads = [];
    if (screening.isJunk) {
      const entry = {
        id: genId('jq'),
        source: 'IndiaMART' as const,
        companyName: String(companyName).trim(),
        contactName: String(contactName ?? 'IndiaMART Buyer').trim(),
        phone: String(phone ?? '').trim() || 'Missing',
        city: String(city ?? 'India').trim(),
        message: String(message).trim(),
        divisionGuess: screening.divisionGuess,
        confidenceScore: screening.confidenceScore,
        flagReason: screening.flagReason,
        signals: screening.signals,
        status: 'Quarantined' as const,
        receivedAt: new Date().toISOString(),
      };
      db.quarantinedLeads.unshift(entry);
      appendAudit(db, {
        ...actor,
        actorRole: actor.role,
        action: 'INDIAMART_JUNK_BLOCKED',
        module: 'leads',
        target: entry.id,
        details: `Quarantined IndiaMART enquiry from ${entry.companyName}: ${entry.flagReason}`,
      });
      saveDb(db);
      return res.status(201).json({ isJunk: true, entry, screening });
    }

    const lead: Lead = {
      id: genId('lead'),
      companyName: String(companyName).trim(),
      contactName: String(contactName ?? 'IndiaMART Buyer').trim(),
      phone: String(phone ?? '').trim(),
      email: '',
      city: String(city ?? 'Mumbai').trim(),
      branchId: 'b-mum',
      region: 'West',
      source: 'IndiaMART',
      priority: 'High',
      temperature: 'Warm',
      aiScore: 'High Intent',
      aiScoreReason: `Passed IndiaMART AI filter (${screening.confidenceScore}% confidence): ${screening.flagReason}`,
      status: 'New',
      assignedAgentId: screening.divisionGuess === 'Fire Evacuation Lifts' ? 'emp-rohan' : 'emp-amit',
      productIds: [],
      estimatedValueInr: screening.divisionGuess === 'Fire Evacuation Lifts' ? 3650000 : 1850000,
      requirementSummary: String(message).trim(),
      nextFollowUpDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      division: screening.divisionGuess,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.leads.unshift(lead);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'INDIAMART_LEAD_APPROVED',
      module: 'leads',
      target: lead.id,
      details: `Auto-qualified IndiaMART lead ${lead.companyName} into ${lead.division}.`,
    });
    saveDb(db);
    return res.status(201).json({ isJunk: false, lead, screening });
  });

  app.post('/api/leads/indiamart/:id/promote', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const entry = (db.quarantinedLeads ?? []).find((q) => q.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Quarantined enquiry not found.' });
    entry.status = 'Approved';
    const lead: Lead = {
      id: genId('lead'),
      companyName: entry.companyName,
      contactName: entry.contactName,
      phone: entry.phone,
      email: '',
      city: entry.city,
      branchId: 'b-mum',
      region: 'West',
      source: 'IndiaMART',
      priority: 'Normal',
      temperature: 'Warm',
      aiScore: 'Medium Intent',
      aiScoreReason: 'Manually promoted from IndiaMART Quarantine by sales team.',
      status: 'New',
      assignedAgentId: actor.role === 'sales_executive' ? actor.actorId : 'emp-amit',
      productIds: [],
      estimatedValueInr: entry.divisionGuess === 'Fire Evacuation Lifts' ? 3650000 : 1850000,
      requirementSummary: entry.message,
      nextFollowUpDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
      division: entry.divisionGuess,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.leads.unshift(lead);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'PROMOTE_QUARANTINED_LEAD',
      module: 'leads',
      target: lead.id,
      details: `Promoted ${entry.companyName} from quarantine to pipeline.`,
    });
    saveDb(db);
    res.json({ lead, entry });
  });

  app.post('/api/leads/indiamart/:id/discard', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const entry = (db.quarantinedLeads ?? []).find((q) => q.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Quarantined enquiry not found.' });
    entry.status = 'Discarded';
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'DISCARD_JUNK_LEAD',
      module: 'leads',
      target: entry.id,
      details: `Discarded junk enquiry ${entry.companyName}.`,
    });
    saveDb(db);
    res.json({ entry });
  });

  app.patch('/api/leads/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const lead = db.leads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const allowed = ['status', 'temperature', 'priority', 'assignedAgentId', 'aiScore', 'aiScoreReason', 'aiScoreReviewedBy', 'nextFollowUpDate', 'requirementSummary', 'estimatedValueInr'];
    for (const key of allowed) {
      if (key in req.body) {
        (lead as any)[key] = req.body[key];
      }
    }
    lead.updatedAt = new Date().toISOString().slice(0, 10);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'UPDATE_LEAD',
      module: 'leads',
      target: lead.id,
      details: `Updated ${lead.companyName}: ${Object.keys(req.body).join(', ')}`,
    });
    saveDb(db);
    res.json({ lead });
  });

  app.post('/api/leads/:id/convert', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const lead = db.leads.find((l) => l.id === req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    let customer = db.customers.find(
      (c) => c.companyName.toLowerCase() === lead.companyName.toLowerCase() || (lead.convertedCustomerId && c.id === lead.convertedCustomerId)
    );
    if (!customer) {
      customer = {
        id: genId('cust'),
        companyName: lead.companyName,
        type: 'Company',
        gstin: String(req.body?.gstin ?? 'PENDING'),
        industrySegment: String(req.body?.industrySegment ?? 'Construction & Infrastructure'),
        branchId: lead.branchId,
        region: lead.region,
        billingAddress: `${lead.city}, India`,
        shippingAddress: `${lead.city} Project Site`,
        siteLocations: [`${lead.city} Site`],
        contacts: [
          {
            id: genId('cnt'),
            name: lead.contactName,
            designation: 'Primary Contact',
            phone: lead.phone,
            email: lead.email,
            isDecisionMaker: true,
          },
        ],
        assignedAgentId: lead.assignedAgentId,
        productInterests: lead.productIds.map((id) => db.products.find((p) => p.id === id)?.model ?? id),
        totalPurchasedInr: 0,
        outstandingPaymentInr: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      db.customers.unshift(customer);
    }

    lead.status = 'Converted';
    lead.aiScore = 'Converted';
    lead.convertedCustomerId = customer.id;
    lead.updatedAt = new Date().toISOString().slice(0, 10);

    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CONVERT_LEAD',
      module: 'customers',
      target: customer.id,
      details: `Converted lead ${lead.companyName} into Customer 360° profile.`,
    });
    saveDb(db);
    res.json({ lead, customer });
  });

  app.post('/api/followups', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { leadId, customerId, title, dueDate, channel, notes, assignedAgentId } = req.body ?? {};
    if (!title?.trim() || !dueDate) {
      return res.status(400).json({ error: 'Title and due date are required.' });
    }
    const followUp = {
      id: genId('fu'),
      leadId,
      customerId,
      assignedAgentId: assignedAgentId || actor.actorId,
      title: title.trim(),
      dueDate,
      channel: channel || 'Phone',
      status: 'Pending' as const,
      notes: String(notes ?? '').trim(),
    };
    db.followUps.unshift(followUp);
    saveDb(db);
    res.status(201).json({ followUp });
  });

  app.patch('/api/followups/:id', (req, res) => {
    const db = loadDb();
    const fu = db.followUps.find((f) => f.id === req.params.id);
    if (!fu) return res.status(404).json({ error: 'Follow-up not found.' });
    if (req.body.status) fu.status = req.body.status;
    saveDb(db);
    res.json({ followUp: fu });
  });

  // --- Customers ---
  app.post('/api/customers', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { companyName, gstin, industrySegment, branchId, region, billingAddress, contactName, phone, email } = req.body ?? {};
    if (!companyName?.trim() || !phone?.trim()) {
      return res.status(400).json({ error: 'Company name and contact phone are required.' });
    }
    const existing = db.customers.find((c) => c.companyName.toLowerCase() === companyName.trim().toLowerCase());
    if (existing) {
      return res.status(409).json({ error: `Customer "${existing.companyName}" already exists.` });
    }
    const branch = db.branches.find((b) => b.id === branchId) ?? db.branches[0];
    const customer = {
      id: genId('cust'),
      companyName: companyName.trim(),
      type: 'Company' as const,
      gstin: String(gstin ?? '').trim(),
      industrySegment: String(industrySegment ?? 'Construction').trim(),
      branchId: branch.id,
      region: region || branch.region,
      billingAddress: String(billingAddress ?? `${branch.city}, India`).trim(),
      shippingAddress: String(billingAddress ?? `${branch.city}, India`).trim(),
      siteLocations: [branch.city],
      contacts: [
        {
          id: genId('cnt'),
          name: String(contactName ?? 'Contact').trim(),
          designation: 'Primary Contact',
          phone: phone.trim(),
          email: String(email ?? '').trim(),
          isDecisionMaker: true,
        },
      ],
      assignedAgentId: actor.role === 'sales_executive' ? actor.actorId : 'emp-amit',
      productInterests: [],
      totalPurchasedInr: 0,
      outstandingPaymentInr: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.customers.unshift(customer);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_CUSTOMER',
      module: 'customers',
      target: customer.id,
      details: `Added customer ${customer.companyName}.`,
    });
    saveDb(db);
    res.status(201).json({ customer });
  });

  // --- Products Catalogue (Admin Editable) ---
  app.post('/api/products', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { model, name, category, capacity, basePriceInr, dealerPriceInr, hsnCode, shortTagline, imageUrl, availability, leadTimeDays } = req.body ?? {};
    if (!model?.trim() || !name?.trim() || !category) {
      return res.status(400).json({ error: 'Model code, name, and category are required.' });
    }
    const product = {
      id: genId('p'),
      model: model.trim(),
      name: name.trim(),
      category,
      shortTagline: String(shortTagline ?? 'Spartan engineered construction machinery.').trim(),
      capacity: String(capacity ?? 'Standard spec').trim(),
      basePriceInr: Number(basePriceInr) || 0,
      dealerPriceInr: Number(dealerPriceInr) || Math.round((Number(basePriceInr) || 0) * 0.9),
      hsnCode: String(hsnCode ?? '8428').trim(),
      availability: availability || 'In Stock',
      leadTimeDays: Number(leadTimeDays) || 10,
      imageUrl: imageUrl?.trim() || null,
      imageSourceLabel: imageUrl?.trim() ? 'Uploaded official image' : 'CAD placeholder — official photo pending upload',
      galleryNotes: ['Primary catalogue photo slot'],
      applications: ['Construction Sites'],
      specs: [{ label: 'Capacity', value: String(capacity ?? 'Standard') }],
      accessories: [],
      relatedSpareIds: [],
      brochureName: `Spartan_${model.replace(/\s+/g, '_')}.pdf`,
      specSourceUrl: 'https://spartanindia.com/',
      active: true,
    };
    db.products.push(product);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_PRODUCT',
      module: 'products',
      target: product.id,
      details: `Added machinery model ${product.model}.`,
    });
    saveDb(db);
    res.status(201).json({ product });
  });

  app.patch('/api/products/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const prod = db.products.find((p) => p.id === req.params.id);
    if (!prod) return res.status(404).json({ error: 'Product not found.' });
    const fields = ['name', 'basePriceInr', 'dealerPriceInr', 'availability', 'imageUrl', 'imageSourceLabel', 'leadTimeDays', 'shortTagline', 'active'];
    for (const f of fields) {
      if (f in req.body) (prod as any)[f] = req.body[f];
    }
    if (req.body.imageUrl) {
      prod.imageSourceLabel = 'Official uploaded image';
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'UPDATE_PRODUCT',
      module: 'products',
      target: prod.id,
      details: `Updated catalogue item ${prod.model}.`,
    });
    saveDb(db);
    res.json({ product: prod });
  });

  // --- Quotations ---
  app.post('/api/quotations', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { customerName, customerId, customerGstin, leadId, items, freightInr, installationInr, gstPct, terms, notes, validUntil } = req.body ?? {};
    if (!customerName?.trim() || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Customer name and at least one product line item are required.' });
    }
    const maxDisc = Math.max(...items.map((i: any) => Number(i.discountPct) || 0));
    const division = req.body?.division || getQuoteDivision({ division: undefined, items }, db.products);
    const lockCheck = checkCorporateRateLock(db.corporateContracts ?? [], customerName, items);
    const requiresApproval = maxDisc > 5 || lockCheck.requiresApproval;

    const totals = calculateQuotationTotals({
      items,
      freightInr: Number(freightInr) || 0,
      installationInr: Number(installationInr) || 0,
      gstPct: Number(gstPct) || 18,
    });
    const seq = 484 + db.quotations.length;
    const quotation = {
      id: genId('q'),
      quoteNumber: division === 'Fire Evacuation Lifts' ? `SEI/FEL/2026/0${seq}` : `SEI/QT/2026/0${seq}`,
      revision: 1,
      customerId,
      customerName: customerName.trim(),
      customerGstin,
      leadId,
      branchId: db.employees.find((e) => e.id === actor.actorId)?.branchId ?? 'b-mum',
      assignedAgentId: actor.actorId,
      status: (requiresApproval ? 'Pending Approval' : 'Draft') as 'Pending Approval' | 'Draft',
      items,
      subtotalInr: totals.subtotalInr,
      discountInr: totals.discountInr,
      freightInr: Number(freightInr) || 0,
      installationInr: Number(installationInr) || 0,
      gstPct: totals.gstPct,
      gstInr: totals.gstInr,
      grandTotalInr: totals.grandTotalInr,
      validUntil: validUntil || new Date(Date.now() + 86400000 * 21).toISOString().slice(0, 10),
      terms: terms || getDivisionTerms(division),
      notes: notes || '',
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
      division,
      rateLockContractId: lockCheck.contract?.id,
      rateLockBreach: lockCheck.requiresApproval,
      rateLockReason: lockCheck.requiresApproval ? lockCheck.violations.join('; ') : undefined,
    };
    db.quotations.unshift(quotation);
    if (lockCheck.requiresApproval) {
      db.notifications.unshift({
        id: genId('n'),
        title: `Rate Lock Alert: ${lockCheck.contract?.accountName}`,
        message: `${quotation.quoteNumber} requires Director override — ${lockCheck.violations[0]}`,
        module: 'quotations',
        severity: 'critical',
        timestamp: new Date().toISOString(),
        read: false,
        division,
      });
    }
    if (leadId) {
      const lead = db.leads.find((l) => l.id === leadId);
      if (lead && lead.status !== 'Converted') {
        lead.status = 'Quotation Sent';
        lead.estimatedValueInr = totals.grandTotalInr;
      }
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_QUOTATION',
      module: 'quotations',
      target: quotation.quoteNumber,
      details: `Created quotation for ${quotation.customerName} (${quotation.status}).`,
    });
    saveDb(db);
    res.status(201).json({ quotation });
  });

  app.patch('/api/quotations/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const quote = db.quotations.find((q) => q.id === req.params.id);
    if (!quote) return res.status(404).json({ error: 'Quotation not found.' });
    if (req.body.status) {
      quote.status = req.body.status;
      if (req.body.status === 'Approved') {
        quote.approvalBy = actor.actorName;
      }
    }
    if (req.body.revisionIncrement) {
      quote.revision += 1;
    }
    quote.updatedAt = new Date().toISOString().slice(0, 10);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'UPDATE_QUOTATION_STATUS',
      module: 'quotations',
      target: quote.quoteNumber,
      details: `Status updated to ${quote.status}.`,
    });
    saveDb(db);
    res.json({ quotation: quote });
  });

  app.post('/api/quotations/:id/convert-to-order', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const quote = db.quotations.find((q) => q.id === req.params.id);
    if (!quote) return res.status(404).json({ error: 'Quotation not found.' });
    const poNumber = String(req.body?.poNumber ?? '').trim() || `PO/${Date.now().toString().slice(-5)}`;
    const advanceInr = Number(req.body?.advanceInr) || Math.round(quote.grandTotalInr * 0.3);

    let cust = quote.customerId ? db.customers.find((c) => c.id === quote.customerId) : undefined;
    if (!cust) {
      cust = db.customers.find((c) => c.companyName.toLowerCase() === quote.customerName.toLowerCase());
    }
    if (!cust) {
      cust = {
        id: genId('cust'),
        companyName: quote.customerName,
        type: 'Company',
        gstin: quote.customerGstin || 'PENDING',
        industrySegment: 'Construction',
        branchId: quote.branchId,
        region: db.branches.find((b) => b.id === quote.branchId)?.region ?? 'West',
        billingAddress: 'India',
        shippingAddress: 'Project Site',
        siteLocations: ['Primary Site'],
        contacts: [],
        assignedAgentId: quote.assignedAgentId,
        productInterests: quote.items.map((i) => i.model),
        totalPurchasedInr: 0,
        outstandingPaymentInr: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      db.customers.unshift(cust);
    }

    const order = {
      id: genId('ord'),
      orderNumber: `SEI/SO/2026/0${916 + db.orders.length}`,
      poNumber,
      quotationId: quote.id,
      customerId: cust.id,
      customerName: cust.companyName,
      branchId: quote.branchId,
      region: cust.region,
      assignedAgentId: quote.assignedAgentId,
      items: quote.items.map((i) => ({
        productId: i.productId,
        model: i.model,
        name: i.name,
        quantity: i.quantity,
        unitPriceInr: i.unitPriceInr,
      })),
      totalValueInr: quote.grandTotalInr,
      paidAmountInr: advanceInr,
      payments: advanceInr > 0 ? [{ id: genId('pay'), date: new Date().toISOString().slice(0, 10), amountInr: advanceInr, mode: 'NEFT/RTGS' as const, reference: `ADV-${poNumber}` }] : [],
      stage: 'Order Confirmation' as const,
      siteLocation: cust.siteLocations[0] || 'Site TBA',
      expectedDeliveryDate: new Date(Date.now() + 86400000 * 21).toISOString().slice(0, 10),
      orderDate: new Date().toISOString().slice(0, 10),
      monthKey: '2026-12',
    };

    quote.status = 'Accepted';
    cust.totalPurchasedInr += order.totalValueInr;
    cust.outstandingPaymentInr += Math.max(0, order.totalValueInr - order.paidAmountInr);
    db.orders.unshift(order);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_ORDER_FROM_QUOTE',
      module: 'orders',
      target: order.orderNumber,
      details: `Converted ${quote.quoteNumber} into confirmed order (${poNumber}).`,
    });
    saveDb(db);
    res.status(201).json({ order, quotation: quote });
  });

  // --- Tally-to-Sales Payment Sync ---
  app.post('/api/integrations/tally/sync', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { orderId, voucherNumber, ledgerName, amountInr, paymentStatus, dueDate, notes } = req.body ?? {};
    const order = db.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return res.status(404).json({ error: 'Order not found for Tally voucher sync.' });
    if (!voucherNumber?.trim()) {
      return res.status(400).json({ error: 'Tally voucher number is required.' });
    }

    const amt = Math.max(0, Number(amountInr) || 0);
    if (amt > 0) {
      order.payments.push({
        id: genId('pay'),
        date: new Date().toISOString().slice(0, 10),
        amountInr: amt,
        mode: 'NEFT/RTGS',
        reference: voucherNumber.trim(),
      });
      order.paidAmountInr = Math.min(order.totalValueInr, order.paidAmountInr + amt);
      const cust = db.customers.find((c) => c.id === order.customerId);
      if (cust) {
        cust.outstandingPaymentInr = Math.max(0, cust.outstandingPaymentInr - amt);
      }
    }

    const resolvedStatus: 'Paid' | 'Pending' | 'Overdue' =
      paymentStatus || (order.paidAmountInr >= order.totalValueInr ? 'Paid' : 'Pending');
    order.paymentStatus = resolvedStatus;
    order.tallyVoucherNo = voucherNumber.trim();
    if (dueDate) order.dueDate = dueDate;
    order.lastTallySyncAt = new Date().toISOString();

    const syncEntry = {
      id: genId('ts'),
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      assignedAgentId: order.assignedAgentId,
      voucherNumber: voucherNumber.trim(),
      ledgerName: String(ledgerName || order.customerName).trim(),
      amountInr: amt,
      paymentStatus: resolvedStatus,
      dueDate,
      syncedBy: `${actor.actorName} (TallyPrime Sync)`,
      syncedAt: new Date().toISOString(),
      notes: String(notes ?? '').trim(),
    };
    if (!db.tallySyncLogs) db.tallySyncLogs = [];
    db.tallySyncLogs.unshift(syncEntry);

    const assignedAgent = db.employees.find((e) => e.id === order.assignedAgentId);
    const severity: 'info' | 'warning' | 'critical' =
      resolvedStatus === 'Overdue' ? 'critical' : resolvedStatus === 'Pending' ? 'warning' : 'info';
    const notification = {
      id: genId('n'),
      title: `Tally Sync: ${order.customerName} — ${resolvedStatus}`,
      message: `${voucherNumber.trim()} posted for ${order.orderNumber}${amt > 0 ? ` (₹${amt.toLocaleString('en-IN')})` : ''}. Alert pushed to ${assignedAgent?.name ?? 'Sales Agent'}.`,
      module: 'orders' as ModuleKey,
      severity,
      timestamp: new Date().toISOString(),
      read: false,
      recipientAgentId: order.assignedAgentId,
      division: order.division,
    };
    db.notifications.unshift(notification);

    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'TALLY_PAYMENT_SYNC',
      module: 'orders',
      target: order.orderNumber,
      details: `Synced Tally voucher ${voucherNumber.trim()} (${resolvedStatus}) — notified ${assignedAgent?.name ?? order.assignedAgentId}.`,
    });
    saveDb(db);
    res.status(201).json({ order, syncEntry, notification });
  });

  // --- Orders ---
  app.patch('/api/orders/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (req.body.stage) {
      order.stage = req.body.stage;
      if (req.body.stage === 'Dispatch' && !order.dispatchDate) {
        order.dispatchDate = new Date().toISOString().slice(0, 10);
      }
    }
    if (req.body.paymentAmountInr) {
      const amt = Number(req.body.paymentAmountInr);
      if (amt > 0) {
        order.payments.push({
          id: genId('pay'),
          date: new Date().toISOString().slice(0, 10),
          amountInr: amt,
          mode: req.body.paymentMode || 'NEFT/RTGS',
          reference: req.body.paymentRef || `REF-${Date.now().toString().slice(-6)}`,
        });
        order.paidAmountInr += amt;
        const cust = db.customers.find((c) => c.id === order.customerId);
        if (cust) {
          cust.outstandingPaymentInr = Math.max(0, cust.outstandingPaymentInr - amt);
        }
        order.paymentStatus = order.paidAmountInr >= order.totalValueInr ? 'Paid' : 'Pending';
      }
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'UPDATE_ORDER',
      module: 'orders',
      target: order.orderNumber,
      details: req.body.stage ? `Moved stage to ${req.body.stage}` : `Logged payment update`,
    });
    saveDb(db);
    res.json({ order });
  });

  // --- Service Tickets ---
  app.post('/api/service-tickets', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { machineId, priority, issueType, description, assignedTechnicianId } = req.body ?? {};
    const machine = db.machines.find((m) => m.id === machineId);
    if (!machine || !description?.trim()) {
      return res.status(400).json({ error: 'Select a valid machine serial number and enter issue description.' });
    }
    const ticket = {
      id: genId('srv'),
      ticketNumber: `SRV-2026-${1107 + db.serviceTickets.length}`,
      machineId: machine.id,
      serialNumber: machine.serialNumber,
      model: machine.model,
      customerId: machine.customerId,
      customerName: machine.customerName,
      branchId: machine.branchId,
      priority: priority || 'High',
      issueType: issueType || 'Breakdown',
      description: description.trim(),
      status: assignedTechnicianId ? ('Assigned' as const) : ('Open' as const),
      assignedTechnicianId: assignedTechnicianId || undefined,
      slaDueAt: new Date(Date.now() + 86400000 * (priority === 'Critical' ? 0.5 : 2)).toISOString(),
      createdAt: new Date().toISOString(),
      sparePartsUsed: [],
    };
    db.serviceTickets.unshift(ticket);
    if (priority === 'Critical' && issueType === 'Breakdown') {
      machine.healthStatus = 'Under Service';
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'CREATE_SERVICE_TICKET',
      module: 'service',
      target: ticket.ticketNumber,
      details: `${ticket.priority} ${ticket.issueType} logged for ${machine.serialNumber}.`,
    });
    saveDb(db);
    res.status(201).json({ ticket });
  });

  app.patch('/api/service-tickets/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const ticket = db.serviceTickets.find((t) => t.id === req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
    if (req.body.status) {
      ticket.status = req.body.status;
      if (req.body.status === 'Resolved' || req.body.status === 'Closed') {
        ticket.resolvedAt = new Date().toISOString();
        const m = db.machines.find((mm) => mm.id === ticket.machineId);
        if (m) m.healthStatus = 'Operational';
      }
    }
    if (req.body.assignedTechnicianId) ticket.assignedTechnicianId = req.body.assignedTechnicianId;
    if (req.body.resolutionNotes) ticket.resolutionNotes = req.body.resolutionNotes;
    if (req.body.spareId) {
      const sp = db.spareParts.find((s) => s.id === req.body.spareId);
      const qty = Math.max(1, Number(req.body.qty) || 1);
      if (sp && sp.stockQty >= qty) {
        sp.stockQty -= qty;
        sp.lastMovement = new Date().toISOString().slice(0, 10);
        ticket.sparePartsUsed.push({ spareId: sp.id, name: sp.name, quantity: qty });
      }
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'UPDATE_SERVICE_TICKET',
      module: 'service',
      target: ticket.ticketNumber,
      details: `Updated status: ${ticket.status}`,
    });
    saveDb(db);
    res.json({ ticket });
  });

  // --- Machines / AMC Renewal ---
  app.patch('/api/machines/:id/renew-amc', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const machine = db.machines.find((m) => m.id === req.params.id);
    if (!machine) return res.status(404).json({ error: 'Machine not found.' });
    machine.amcStatus = 'Active';
    machine.amcEndDate = req.body.newEndDate || '2028-01-13';
    machine.amcAnnualValueInr = Number(req.body.annualValueInr) || machine.amcAnnualValueInr || 65000;
    machine.healthStatus = 'Operational';
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'RENEW_AMC',
      module: 'machines',
      target: machine.serialNumber,
      details: `Renewed AMC until ${machine.amcEndDate}.`,
    });
    saveDb(db);
    res.json({ machine });
  });

  // --- Spare Parts Stock Adjustment ---
  app.patch('/api/spare-parts/:id', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const sp = db.spareParts.find((s) => s.id === req.params.id);
    if (!sp) return res.status(404).json({ error: 'Spare part not found.' });
    if (typeof req.body.delta === 'number') {
      sp.stockQty = Math.max(0, sp.stockQty + req.body.delta);
      sp.lastMovement = new Date().toISOString().slice(0, 10);
    }
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'ADJUST_STOCK',
      module: 'inventory',
      target: sp.sku,
      details: `Adjusted stock by ${req.body.delta} (new qty: ${sp.stockQty}).`,
    });
    saveDb(db);
    res.json({ sparePart: sp });
  });

  // --- Dealers ---
  app.post('/api/dealers', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { companyName, contactPerson, phone, email, city, region, territory, annualTargetInr } = req.body ?? {};
    if (!companyName?.trim() || !contactPerson?.trim()) {
      return res.status(400).json({ error: 'Company name and contact person are required.' });
    }
    const dealer = {
      id: genId('dlr'),
      companyName: companyName.trim(),
      contactPerson: contactPerson.trim(),
      phone: String(phone ?? '').trim(),
      email: String(email ?? '').trim(),
      city: String(city ?? '').trim(),
      region: region || 'West',
      territory: String(territory ?? city ?? '').trim(),
      verificationStatus: 'Pending Review' as const,
      commissionPct: 5.5,
      annualTargetInr: Number(annualTargetInr) || 10000000,
      achievedSalesInr: 0,
      activeEnquiries: 0,
      discountTierPct: 7,
    };
    db.dealers.unshift(dealer);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'REGISTER_DEALER',
      module: 'team',
      target: dealer.id,
      details: `Registered dealer ${dealer.companyName}.`,
    });
    saveDb(db);
    res.status(201).json({ dealer });
  });

  // --- Calls & AI Call Intelligence ---
  app.post('/api/calls', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { companyName, contactName, phoneNumber, direction, durationSec, status, language, consentRecorded, leadId, customerId, notes } = req.body ?? {};
    if (!companyName?.trim() || !phoneNumber?.trim()) {
      return res.status(400).json({ error: 'Company name and phone number are required.' });
    }
    const call = {
      id: genId('call'),
      direction: direction || 'Outgoing',
      leadId,
      customerId,
      companyName: companyName.trim(),
      contactName: String(contactName ?? 'Prospect').trim(),
      phoneNumber: phoneNumber.trim(),
      agentId: actor.actorId,
      branchId: db.employees.find((e) => e.id === actor.actorId)?.branchId ?? 'b-mum',
      dateTime: new Date().toISOString(),
      durationSec: Number(durationSec) || 0,
      status: status || 'Connected',
      consentRecorded: consentRecorded !== false,
      language: language || 'Hinglish',
      recordingLabel: consentRecorded !== false ? 'CRM Dialer Log — Consent Captured' : 'CRM Call Log — No Recording',
      aiClassification: 'Medium Intent' as const,
      aiSummary: String(notes ?? '').trim() || 'Call logged from CRM dialer. Upload audio or transcript to run AI Call Intelligence extraction.',
      nextActions: ['Review follow-up requirement and update quotation stage'],
      extractedFacts: [],
      transcript: [],
    };
    db.calls.unshift(call);
    appendAudit(db, {
      ...actor,
      actorRole: actor.role,
      action: 'LOG_CALL',
      module: 'calls',
      target: call.id,
      details: `Logged ${call.direction} call to ${call.companyName} (${call.durationSec}s).`,
    });
    saveDb(db);
    res.status(201).json({ call });
  });

  app.post('/api/ai/analyze-call', async (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    try {
      const { audioBase64, mimeType, rawTranscriptText, companyName, contactName, languageHint, callId, leadId, customerId } = req.body ?? {};
      const result = await transcribeAndAnalyzeAudio({
        audioBase64,
        mimeType,
        rawTranscriptText,
        companyName: companyName || 'Customer',
        contactName: contactName || 'Contact',
        agentName: actor.actorName,
        languageHint: languageHint || 'Hinglish',
      });

      const targetCallId = callId || genId('call');
      const existing = db.calls.find((c) => c.id === callId);
      const segments = (result.transcriptSegments ?? []).map((s: any, idx: number) => ({
        id: `seg-${targetCallId}-${idx}`,
        speaker: s.speaker === 'Agent' ? 'Agent' : 'Customer',
        speakerName: s.speaker === 'Agent' ? actor.actorName : contactName || 'Customer',
        startSec: Number(s.startSec) || idx * 18,
        endSec: Number(s.endSec) || (idx + 1) * 18,
        language: 'hinglish' as const,
        text: String(s.text || ''),
      }));

      const facts = (result.extractedFacts ?? []).map((f: any) => ({
        field: f.field,
        value: f.value,
        callId: targetCallId,
        timestampSec: Number(f.timestampSec) || 0,
        excerpt: f.excerpt,
      }));

      if (existing) {
        existing.aiClassification = result.aiClassification;
        existing.aiSummary = result.aiSummary;
        existing.nextActions = result.nextActions ?? [];
        existing.extractedFacts = facts;
        existing.transcript = segments;
        existing.communicationQualityNotes = result.communicationQualityNotes;
        existing.productKnowledgeNote = result.productKnowledgeNote;
        existing.isLiveAnalyzed = true;
        saveDb(db);
        return res.json({ call: existing, analysis: result });
      }

      const newCall = {
        id: targetCallId,
        direction: 'Outgoing' as const,
        leadId,
        customerId,
        companyName: companyName || 'Prospect Company',
        contactName: contactName || 'Contact',
        phoneNumber: '+91 98200 00000',
        agentId: actor.actorId,
        branchId: db.employees.find((e) => e.id === actor.actorId)?.branchId ?? 'b-mum',
        dateTime: new Date().toISOString(),
        durationSec: segments.length > 0 ? segments[segments.length - 1].endSec : 120,
        status: 'Connected' as const,
        consentRecorded: true,
        language: (languageHint || 'Hinglish') as 'Hindi' | 'English' | 'Hinglish',
        recordingLabel: audioBase64 ? 'Uploaded Call Audio — AI Transcribed' : 'Analyzed Transcript',
        hasUploadedAudio: Boolean(audioBase64),
        aiClassification: result.aiClassification,
        aiSummary: result.aiSummary,
        nextActions: result.nextActions ?? [],
        extractedFacts: facts,
        transcript: segments,
        communicationQualityNotes: result.communicationQualityNotes,
        productKnowledgeNote: result.productKnowledgeNote,
        isLiveAnalyzed: true,
      };
      db.calls.unshift(newCall);
      appendAudit(db, {
        ...actor,
        actorRole: actor.role,
        action: 'AI_ANALYZE_CALL',
        module: 'calls',
        target: newCall.id,
        details: `AI transcribed & scored call for ${newCall.companyName}: ${newCall.aiClassification}.`,
      });
      saveDb(db);
      return res.json({ call: newCall, analysis: result });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || 'Unable to analyze call audio. Check the AI service configuration.',
      });
    }
  });

  // --- Spartan AI Assistant ---
  app.post('/api/ai/assistant', async (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    const { message, history, preferredLanguage } = req.body ?? {};
    if (!message?.trim()) {
      return res.status(400).json({ error: 'Please enter or speak a question.' });
    }
    try {
      const result = await runSpartanAssistant({
        db,
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        role: actor.role,
        actorId: actor.actorId,
        preferredLanguage: preferredLanguage || 'auto',
      });
      res.json(result);
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Spartan AI could not complete the request. Check the AI service configuration.',
      });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    const { text, language } = req.body ?? {};
    if (!text?.trim()) {
      return res.status(400).json({ error: 'Text is required for voice synthesis.' });
    }
    try {
      const audio = await synthesizeSpartanVoice(text.trim(), language || 'en-IN');
      res.json(audio);
    } catch (err: any) {
      res.status(502).json({
        error: err?.message || 'Voice synthesis failed.',
      });
    }
  });

  // --- Reports CSV Export ---
  app.get('/api/reports/export', (req, res) => {
    const db = loadDb();
    const reportType = String(req.query.type || 'sales');
    let csv = '';
    if (reportType === 'leads') {
      csv = buildCsv(
        ['Company', 'Contact', 'Phone', 'Branch', 'Source', 'Status', 'AI Score', 'Est Value (INR)'],
        db.leads.map((l) => [l.companyName, l.contactName, l.phone, l.branchId, l.source, l.status, l.aiScore, l.estimatedValueInr])
      );
    } else if (reportType === 'inventory') {
      csv = buildCsv(
        ['SKU', 'Part Name', 'Category', 'Warehouse', 'Stock Qty', 'Min Stock', 'Unit Price (INR)'],
        db.spareParts.map((s) => [s.sku, s.name, s.category, s.warehouse, s.stockQty, s.minStockQty, s.unitPriceInr])
      );
    } else if (reportType === 'amc') {
      csv = buildCsv(
        ['Serial Number', 'Model', 'Customer', 'Site', 'AMC Status', 'End Date', 'Annual Value (INR)'],
        db.machines.map((m) => [m.serialNumber, m.model, m.customerName, m.siteLocation, m.amcStatus, m.amcEndDate ?? '', m.amcAnnualValueInr ?? 0])
      );
    } else if (reportType === 'agents') {
      const perf = computeAgentPerformance(db);
      csv = buildCsv(
        ['Agent', 'Designation', 'Total Calls', 'Connected', 'Pending Leads', 'Converted', 'Revenue (INR)', 'Target Attainment %'],
        perf.map((p) => [p.name, p.designation, p.totalCalls, p.connectedCalls, p.pendingLeads, p.convertedLeads, p.revenueInr, p.targetAttainmentPct])
      );
    } else {
      csv = buildCsv(
        ['Order No', 'PO No', 'Customer', 'Region', 'Stage', 'Total (INR)', 'Paid (INR)', 'Pending (INR)', 'Order Date'],
        db.orders.map((o) => [o.orderNumber, o.poNumber, o.customerName, o.region, o.stage, o.totalValueInr, o.paidAmountInr, Math.max(0, o.totalValueInr - o.paidAmountInr), o.orderDate])
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="spartan_${reportType}_report.csv"`);
    res.send(csv);
  });

  // --- Notifications Mark Read ---
  app.post('/api/notifications/read-all', (_req, res) => {
    const db = loadDb();
    db.notifications.forEach((n) => (n.read = true));
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Demo Reset (Admin Only) ---
  app.post('/api/admin/reset-seed', (req, res) => {
    const db = loadDb();
    const actor = getActor(req, db);
    if (actor.role !== 'super_admin' && actor.role !== 'management') {
      return res.status(403).json({ error: 'Only Super Admin or Management can reset seed records.' });
    }
    const fresh = createSeedDatabase();
    saveDb(fresh);
    res.json({ ok: true });
  });

  // --- Static Frontend / Vite Dev Middleware ---
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Spartan CRM server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Spartan CRM server:', err);
  process.exit(1);
});