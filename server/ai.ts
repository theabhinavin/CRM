import { GoogleGenAI } from '@google/genai';
import type { CrmDatabase, ModuleKey, RoleKey } from '../src/types';
import {
  calculateDashboardMetrics,
  computeAgentPerformance,
  formatInr,
} from '../src/lib/crmLogic.ts';
import { appendAudit, genId, saveDb } from './store.ts';

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('The AI provider API key is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getAudioClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('The AI provider API key is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface AssistantActionResult {
  navigate?: { module: ModuleKey; entityId?: string; label: string };
  mutated?: boolean;
  pendingConfirmation?: {
    actionType: 'send_quotation' | 'assign_lead';
    summary: string;
    payload: Record<string, string>;
  };
}

export interface AssistantResponse {
  reply: string;
  languageDetected: string;
  usedTools: string[];
  actions: AssistantActionResult[];
  dataSnippet?: {
    title: string;
    items: { label: string; value: string }[];
  };
}

function getScopedDb(db: CrmDatabase, role: RoleKey, actorId: string): CrmDatabase {
  const emp = db.employees.find((e) => e.id === actorId);
  if (role === 'super_admin' || role === 'management' || role === 'sales_manager' || role === 'service_manager') {
    return db;
  }
  if (role === 'branch_manager' && emp) {
    return {
      ...db,
      leads: db.leads.filter((l) => l.branchId === emp.branchId),
      orders: db.orders.filter((o) => o.branchId === emp.branchId),
      customers: db.customers.filter((c) => c.branchId === emp.branchId),
      quotations: db.quotations.filter((q) => q.branchId === emp.branchId),
      calls: db.calls.filter((c) => c.branchId === emp.branchId),
      serviceTickets: db.serviceTickets.filter((t) => t.branchId === emp.branchId),
      machines: db.machines.filter((m) => m.branchId === emp.branchId),
    };
  }
  if (role === 'sales_executive') {
    return {
      ...db,
      leads: db.leads.filter((l) => l.assignedAgentId === actorId),
      orders: db.orders.filter((o) => o.assignedAgentId === actorId),
      customers: db.customers.filter((c) => c.assignedAgentId === actorId),
      quotations: db.quotations.filter((q) => q.assignedAgentId === actorId),
      calls: db.calls.filter((c) => c.agentId === actorId),
    };
  }
  if (role === 'customer' && emp?.linkedCustomerId) {
    const cid = emp.linkedCustomerId;
    return {
      ...db,
      leads: [],
      employees: [],
      calls: [],
      customers: db.customers.filter((c) => c.id === cid),
      orders: db.orders.filter((o) => o.customerId === cid),
      quotations: db.quotations.filter((q) => q.customerId === cid),
      machines: db.machines.filter((m) => m.customerId === cid),
      serviceTickets: db.serviceTickets.filter((t) => t.customerId === cid),
    };
  }
  return {
    ...db,
    leads: [],
    calls: [],
  };
}

export async function runSpartanAssistant(params: {
  db: CrmDatabase;
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  role: RoleKey;
  actorId: string;
  preferredLanguage?: 'auto' | 'hinglish' | 'hi' | 'en';
}): Promise<AssistantResponse> {
  const ai = getClient();
  const scoped = getScopedDb(params.db, params.role, params.actorId);
  const actor = params.db.employees.find((e) => e.id === params.actorId);
  const actions: AssistantActionResult[] = [];
  const usedTools: string[] = [];
  let dataSnippet: AssistantResponse['dataSnippet'];

  const tools = [
    {
      type: 'function' as const,
      name: 'get_sales_summary',
      description: 'Get live sales metrics from the CRM including monthly revenue, previous month comparison, YoY, pending quotations, outstanding payments, and top products.',
      parameters: {
        type: 'object',
        properties: {
          monthKey: { type: 'string', description: 'Optional month key like 2026-12 or 2026-11. Defaults to 2026-12.' },
        },
      },
    },
    {
      type: 'function' as const,
      name: 'search_leads',
      description: 'Search and filter leads by status, AI intent score, agent name, or product model.',
      parameters: {
        type: 'object',
        properties: {
          agentName: { type: 'string', description: 'Optional agent first or full name, e.g. Amit.' },
          aiScore: { type: 'string', description: 'Optional: High Intent, Medium Intent, Low Intent, Dormant, Converted.' },
          pendingOnly: { type: 'boolean', description: 'If true, exclude Converted and Lost leads.' },
        },
      },
    },
    {
      type: 'function' as const,
      name: 'get_customer_360',
      description: 'Retrieve full Customer 360 profile, recent call transcript highlights, requirements, orders, machines, and pending quotes by company name.',
      parameters: {
        type: 'object',
        properties: {
          companyQuery: { type: 'string', description: 'Company name or partial match, e.g. ABC Construction, Lodha, Prestige.' },
        },
        required: ['companyQuery'],
      },
    },
    {
      type: 'function' as const,
      name: 'get_agent_performance',
      description: 'Get live sales agent performance metrics: connected calls, qualified leads, conversions, pending leads, and overdue follow-ups.',
      parameters: { type: 'object', properties: { _dummy: { type: 'string' } } },
    },
    {
      type: 'function' as const,
      name: 'get_service_and_amc_alerts',
      description: 'Get open service breakdown tickets, expiring AMC contracts, and low-stock spare parts.',
      parameters: { type: 'object', properties: { _dummy: { type: 'string' } } },
    },
    {
      type: 'function' as const,
      name: 'create_followup_reminder',
      description: 'Create a real follow-up reminder in the CRM for a lead or customer.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short action title.' },
          dueDate: { type: 'string', description: 'ISO date YYYY-MM-DD.' },
          leadCompany: { type: 'string', description: 'Optional matching company name.' },
          channel: { type: 'string', description: 'Phone, WhatsApp, Site Visit, or Email.' },
        },
        required: ['title', 'dueDate'],
      },
    },
    {
      type: 'function' as const,
      name: 'navigate_crm_view',
      description: 'Open a specific module in the Spartan CRM interface visually alongside your spoken reply.',
      parameters: {
        type: 'object',
        properties: {
          module: {
            type: 'string',
            description: 'One of: dashboard, leads, customers, products, quotations, orders, calls, service, machines, inventory, team, reports, portal, admin.',
          },
          label: { type: 'string', description: 'Friendly label for the UI navigation button.' },
          entityId: { type: 'string', description: 'Optional ID to open directly.' },
        },
        required: ['module', 'label'],
      },
    },
  ];

  const executeTool = (name: string, args: Record<string, any>) => {
    usedTools.push(name);
    if (name === 'get_sales_summary') {
      const mKey = typeof args.monthKey === 'string' && args.monthKey ? args.monthKey : '2026-12';
      const metrics = calculateDashboardMetrics(scoped, { monthKey: mKey });
      const prodRev = new Map<string, number>();
      for (const ord of scoped.orders) {
        for (const item of ord.items) {
          prodRev.set(item.model, (prodRev.get(item.model) ?? 0) + item.quantity * item.unitPriceInr);
        }
      }
      const topProducts = Array.from(prodRev.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([model, revenue]) => ({ model, revenueInr: revenue, formatted: formatInr(revenue, true) }));
      dataSnippet = {
        title: `Live Sales Snapshot (${mKey})`,
        items: [
          { label: 'Monthly Confirmed Sales', value: formatInr(metrics.monthlySalesInr, true) },
          { label: 'vs Previous Month', value: `${metrics.monthOverMonthPct >= 0 ? '+' : ''}${metrics.monthOverMonthPct}%` },
          { label: 'Outstanding Payments', value: formatInr(metrics.outstandingPaymentsInr, true) },
          { label: 'Pending Quotations', value: `${metrics.pendingQuotationsCount} (${formatInr(metrics.pendingQuotationsValueInr, true)})` },
        ],
      };
      actions.push({ navigate: { module: 'dashboard', label: 'Open Executive Dashboard' } });
      return {
        monthKey: mKey,
        monthlySales: formatInr(metrics.monthlySalesInr, true),
        monthlySalesInr: metrics.monthlySalesInr,
        previousMonthSales: formatInr(metrics.previousMonthSalesInr, true),
        monthOverMonthPct: metrics.monthOverMonthPct,
        yearlySales: formatInr(metrics.yearlySalesInr, true),
        outstandingPayments: formatInr(metrics.outstandingPaymentsInr, true),
        pendingQuotationsCount: metrics.pendingQuotationsCount,
        pendingQuotationsValue: formatInr(metrics.pendingQuotationsValueInr, true),
        confirmedOrdersCount: metrics.confirmedOrdersCount,
        topProducts,
      };
    }

    if (name === 'search_leads') {
      const agentFilter = String(args.agentName ?? '').toLowerCase();
      const scoreFilter = String(args.aiScore ?? '').toLowerCase();
      const pendingOnly = args.pendingOnly !== false;
      const filtered = scoped.leads.filter((l) => {
        if (pendingOnly && (l.status === 'Converted' || l.status === 'Lost')) return false;
        if (scoreFilter && !l.aiScore.toLowerCase().includes(scoreFilter)) return false;
        if (agentFilter) {
          const emp = params.db.employees.find((e) => e.id === l.assignedAgentId);
          if (!emp || !emp.name.toLowerCase().includes(agentFilter)) return false;
        }
        return true;
      });
      dataSnippet = {
        title: `Matched Leads (${filtered.length})`,
        items: filtered.slice(0, 4).map((l) => ({
          label: `${l.companyName} (${l.aiScore})`,
          value: formatInr(l.estimatedValueInr, true),
        })),
      };
      actions.push({ navigate: { module: 'leads', label: 'Open Leads Pipeline' } });
      return {
        count: filtered.length,
        leads: filtered.map((l) => {
          const emp = params.db.employees.find((e) => e.id === l.assignedAgentId);
          return {
            company: l.companyName,
            contact: l.contactName,
            status: l.status,
            aiScore: l.aiScore,
            agent: emp?.name ?? l.assignedAgentId,
            estimatedValue: formatInr(l.estimatedValueInr, true),
            requirement: l.requirementSummary,
          };
        }),
      };
    }

    if (name === 'get_customer_360') {
      const q = String(args.companyQuery ?? '').toLowerCase();
      const cust = scoped.customers.find((c) => c.companyName.toLowerCase().includes(q));
      const relatedCalls = scoped.calls.filter(
        (c) => c.companyName.toLowerCase().includes(q) || (cust && c.customerId === cust.id)
      );
      const relatedQuotes = scoped.quotations.filter(
        (qt) => qt.customerName.toLowerCase().includes(q) || (cust && qt.customerId === cust.id)
      );
      const relatedOrders = scoped.orders.filter(
        (o) => o.customerName.toLowerCase().includes(q) || (cust && o.customerId === cust.id)
      );
      if (!cust && relatedCalls.length === 0) {
        return { found: false, message: `No authorized CRM record matched "${args.companyQuery}".` };
      }
      if (cust) {
        actions.push({
          navigate: { module: 'customers', entityId: cust.id, label: `Open ${cust.companyName} 360°` },
        });
      }
      dataSnippet = {
        title: cust ? cust.companyName : relatedCalls[0].companyName,
        items: [
          { label: 'Total Purchased', value: cust ? formatInr(cust.totalPurchasedInr, true) : 'Lead' },
          { label: 'Outstanding', value: cust ? formatInr(cust.outstandingPaymentInr, true) : '₹0' },
          { label: 'Recorded Calls', value: String(relatedCalls.length) },
          { label: 'Quotations', value: String(relatedQuotes.length) },
        ],
      };
      return {
        found: true,
        customer: cust
          ? {
              companyName: cust.companyName,
              gstin: cust.gstin,
              region: cust.region,
              totalPurchased: formatInr(cust.totalPurchasedInr, true),
              outstanding: formatInr(cust.outstandingPaymentInr, true),
              insightsSummary: cust.consolidatedInsights?.summary,
            }
          : null,
        latestCall: relatedCalls[0]
          ? {
              date: relatedCalls[0].dateTime,
              language: relatedCalls[0].language,
              aiSummary: relatedCalls[0].aiSummary,
              extractedFacts: relatedCalls[0].extractedFacts.map((f) => `${f.field}: ${f.value}`),
            }
          : null,
        quotations: relatedQuotes.map((qt) => ({
          quoteNumber: qt.quoteNumber,
          status: qt.status,
          grandTotal: formatInr(qt.grandTotalInr, true),
        })),
        ordersCount: relatedOrders.length,
      };
    }

    if (name === 'get_agent_performance') {
      const perf = computeAgentPerformance(scoped);
      const sorted = [...perf].sort((a, b) => b.convertedLeads - a.convertedLeads || b.revenueInr - a.revenueInr);
      dataSnippet = {
        title: 'Sales Agent Leaderboard',
        items: sorted.slice(0, 4).map((p) => ({
          label: `${p.name} (${p.convertedLeads} conv · ${p.pendingLeads} pend)`,
          value: formatInr(p.revenueInr, true),
        })),
      };
      actions.push({ navigate: { module: 'calls', label: 'Open Agent Call Analytics' } });
      return { agents: sorted };
    }

    if (name === 'get_service_and_amc_alerts') {
      const openTickets = scoped.serviceTickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed');
      const expiringAmcs = scoped.machines.filter(
        (m) => m.amcStatus === 'Expiring Soon' || m.amcStatus === 'Expired'
      );
      const lowStock = scoped.spareParts.filter((s) => s.stockQty <= s.minStockQty);
      dataSnippet = {
        title: 'Service, AMC & Spares Alerts',
        items: [
          { label: 'Open Service Tickets', value: String(openTickets.length) },
          { label: 'Expiring AMCs', value: String(expiringAmcs.length) },
          { label: 'Low-Stock Spare SKUs', value: String(lowStock.length) },
        ],
      };
      actions.push({ navigate: { module: 'service', label: 'Open Service Tickets' } });
      return {
        openTickets: openTickets.map((t) => ({
          ticketNumber: t.ticketNumber,
          customer: t.customerName,
          model: t.model,
          priority: t.priority,
          status: t.status,
          description: t.description,
        })),
        expiringAmcs: expiringAmcs.map((m) => ({
          serialNumber: m.serialNumber,
          model: m.model,
          customer: m.customerName,
          amcEndDate: m.amcEndDate,
          annualValue: formatInr(m.amcAnnualValueInr ?? 0, true),
        })),
        lowStockParts: lowStock.map((p) => ({ sku: p.sku, name: p.name, stockQty: p.stockQty, minStockQty: p.minStockQty })),
      };
    }

    if (name === 'create_followup_reminder') {
      const matchedLead = args.leadCompany
        ? params.db.leads.find((l) => l.companyName.toLowerCase().includes(String(args.leadCompany).toLowerCase()))
        : undefined;
      const fu = {
        id: genId('fu'),
        leadId: matchedLead?.id,
        customerId: matchedLead?.convertedCustomerId,
        assignedAgentId: params.actorId,
        title: String(args.title || 'AI Follow-up Reminder'),
        dueDate: String(args.dueDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10)),
        channel: (['Phone', 'WhatsApp', 'Site Visit', 'Email'].includes(args.channel) ? args.channel : 'Phone') as
          | 'Phone'
          | 'WhatsApp'
          | 'Site Visit'
          | 'Email',
        status: 'Pending' as const,
        notes: 'Created via Spartan AI voice command.',
        createdByAi: true,
      };
      params.db.followUps.unshift(fu);
      appendAudit(params.db, {
        actorId: params.actorId,
        actorName: actor?.name ?? 'User',
        actorRole: params.role,
        action: 'AI_CREATE_FOLLOWUP',
        module: 'leads',
        target: fu.id,
        details: `Spartan AI scheduled follow-up: ${fu.title} (${fu.dueDate}).`,
      });
      saveDb(params.db);
      actions.push({ mutated: true, navigate: { module: 'leads', label: 'View Follow-up in Leads' } });
      return { success: true, followUp: fu };
    }

    if (name === 'navigate_crm_view') {
      actions.push({
        navigate: {
          module: args.module as ModuleKey,
          entityId: args.entityId,
          label: String(args.label || `Open ${args.module}`),
        },
      });
      return { navigated: true, module: args.module };
    }

    return { error: `Unknown tool ${name}` };
  };

  const langRule =
    params.preferredLanguage === 'hi'
      ? 'Respond in natural Hindi (Devanagari script mixed naturally with English machinery model codes like SPM 100V).'
      : params.preferredLanguage === 'en'
      ? 'Respond in concise, executive English.'
      : 'Match the user language naturally: reply in warm, professional Hinglish if they ask in Hindi/Hinglish, or crisp English if they ask in English.';

  const systemInstruction = `You are Spartan AI — the female executive voice business assistant for Spartan Engineering Industries (Spartan India).
Tagline: "Your Business. Your Data. Just Ask."
Current user: ${actor?.name ?? 'User'} | Role: ${params.role} | Active scope: ${params.db.roles.find((r) => r.key === params.role)?.scope ?? 'org'}.

CRITICAL RULES:
- ALWAYS call the provided CRM tools to answer ANY question about sales, revenue, leads, customers, call summaries, agent performance, service tickets, AMCs, or spare parts.
- NEVER invent numbers, specifications, or customer records. If a record is not returned by a tool (or outside the user's role scope), say so honestly.
- Keep spoken answers concise (2–4 crisp sentences), clear, warm, and natural so they sound great when read aloud.
- When referencing currency, say lakhs/crores clearly (e.g. ₹1.08 Cr, ₹44 L).
- ${langRule}`;

  const historyLines = params.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Spartan AI'}: ${h.text}`)
    .join('\n');

  const promptText = historyLines
    ? `Recent conversation context:\n${historyLines}\n\nLatest user question: ${params.message}`
    : params.message;

  const turn1 = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: promptText,
    tools,
    store: false,
  });

  const functionCalls = (turn1.steps ?? []).filter(
    (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call'
  );

  let finalText = turn1.output_text ?? '';

  if (functionCalls.length > 0) {
    const resultSteps = functionCalls.map((call) => {
      let args: Record<string, any> = {};
      try {
        args =
          typeof call.arguments === 'string'
            ? JSON.parse(call.arguments)
            : (call.arguments as Record<string, any>) ?? {};
      } catch {
        args = {};
      }
      const out = executeTool(call.name, args);
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(out),
      };
    });

    const turn2 = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        { type: 'user_input' as const, content: [{ type: 'text' as const, text: promptText }] },
        ...(turn1.steps ?? []),
        ...resultSteps,
      ],
      tools,
      store: false,
    });

    finalText = turn2.output_text ?? finalText;
  }

  appendAudit(params.db, {
    actorId: params.actorId,
    actorName: actor?.name ?? 'User',
    actorRole: params.role,
    action: 'SPARTAN_AI_QUERY',
    module: 'spartan-ai',
    target: usedTools.join(', ') || 'direct',
    details: params.message.slice(0, 120),
  });
  saveDb(params.db);

  return {
    reply: finalText.trim() || 'I checked the live CRM records but did not receive a summary response.',
    languageDetected: /[\u0900-\u097F]|\b(kitni|kitna|dikhao|hui|kaun|kisne|hai|hain|mahine|pichhle|iski|uski|baat)\b/i.test(
      params.message
    )
      ? 'Hinglish / Hindi'
      : 'English',
    usedTools,
    actions,
    dataSnippet,
  };
}

export async function synthesizeSpartanVoice(text: string, language = 'en-IN'): Promise<{ audioBase64: string; mimeType: string }> {
  const audioAi = getAudioClient();
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: text.slice(0, 900),
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, confident, professional female Indian corporate executive assistant',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language,
          voice: 'Kore',
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('TTS model returned no audio output.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function transcribeAndAnalyzeAudio(params: {
  audioBase64?: string;
  mimeType?: string;
  rawTranscriptText?: string;
  companyName: string;
  contactName: string;
  agentName: string;
  languageHint: string;
}) {
  let transcriptText = (params.rawTranscriptText ?? '').trim();

  if (params.audioBase64 && params.mimeType) {
    const audioAi = getAudioClient();
    const tx = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: params.audioBase64,
          mime_type: params.mimeType,
        },
        {
          type: 'text',
          text: `Transcribe this sales call between ${params.agentName} (Spartan India) and ${params.contactName} (${params.companyName}). Support Hindi, English, and Hinglish accurately. Format speaker turns cleanly.`,
        },
      ],
      store: false,
    });
    transcriptText = (tx.output_text ?? '').trim();
  }

  if (!transcriptText) {
    throw new Error('No audio or transcript text provided.');
  }

  const ai = getClient();
  const analysis = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an enterprise sales call analyst for Spartan Engineering Industries India (passenger hoists, bar bending/cutting machines, rope suspended platforms, fire evacuation lifts, concrete placer booms). Extract only facts explicitly supported by the transcript. Never invent missing budget, dates, or specs.',
    input: `Analyze this call transcript between Agent "${params.agentName}" and Customer "${params.contactName}" from "${params.companyName}" (language hint: ${params.languageHint}).\n\nTRANSCRIPT:\n${transcriptText}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          aiClassification: {
            type: 'string',
            enum: ['High Intent', 'Medium Intent', 'Low Intent', 'Unqualified', 'Dormant'],
          },
          aiSummary: { type: 'string' },
          nextActions: { type: 'array', items: { type: 'string' } },
          extractedFacts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string' },
                value: { type: 'string' },
                timestampSec: { type: 'integer' },
                excerpt: { type: 'string' },
              },
              required: ['field', 'value', 'timestampSec', 'excerpt'],
            },
          },
          transcriptSegments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speaker: { type: 'string', enum: ['Agent', 'Customer'] },
                startSec: { type: 'integer' },
                endSec: { type: 'integer' },
                text: { type: 'string' },
              },
              required: ['speaker', 'startSec', 'endSec', 'text'],
            },
          },
          communicationQualityNotes: { type: 'string' },
          productKnowledgeNote: { type: 'string' },
        },
        required: [
          'aiClassification',
          'aiSummary',
          'nextActions',
          'extractedFacts',
          'transcriptSegments',
        ],
      },
    },
  });

  const parsed = JSON.parse((analysis.output_text ?? '{}').trim());
  return { rawTranscript: transcriptText, ...parsed };
}
