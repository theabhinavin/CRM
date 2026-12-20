import type {
  CallRecord,
  CrmDatabase,
  DashboardMetrics,
  Lead,
  Product,
  Quotation,
  QuotationItem,
  RoleDefinition,
  RoleKey,
  ModuleKey,
  Order,
  Machine,
} from '../types';

export function formatInr(amount: number, compact = false): string {
  if (!Number.isFinite(amount)) return '₹0';
  if (compact) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (abs >= 10_000_000) {
      return `${sign}₹${(abs / 10_000_000).toFixed(2).replace(/\.00$/, '')} Cr`;
    }
    if (abs >= 100_000) {
      return `${sign}₹${(abs / 100_000).toFixed(abs % 100_000 === 0 ? 0 : 1)} L`;
    }
    if (abs >= 1_000) {
      return `${sign}₹${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    }
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function calculateQuotationTotals(params: {
  items: QuotationItem[];
  freightInr: number;
  installationInr: number;
  gstPct?: number;
}): {
  subtotalInr: number;
  discountInr: number;
  taxableInr: number;
  gstPct: number;
  gstInr: number;
  grandTotalInr: number;
} {
  const gstPct = params.gstPct ?? 18;
  let subtotalInr = 0;
  let discountInr = 0;

  for (const item of params.items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unit = Math.max(0, Number(item.unitPriceInr) || 0);
    const discPct = Math.min(100, Math.max(0, Number(item.discountPct) || 0));
    const lineGross = qty * unit;
    subtotalInr += lineGross;
    discountInr += (lineGross * discPct) / 100;
  }

  const freight = Math.max(0, Number(params.freightInr) || 0);
  const installation = Math.max(0, Number(params.installationInr) || 0);
  const taxableInr = Math.max(0, subtotalInr - discountInr + freight + installation);
  const gstInr = Math.round((taxableInr * gstPct) / 100);
  const grandTotalInr = Math.round(taxableInr + gstInr);

  return {
    subtotalInr: Math.round(subtotalInr),
    discountInr: Math.round(discountInr),
    taxableInr: Math.round(taxableInr),
    gstPct,
    gstInr,
    grandTotalInr,
  };
}

export function findDuplicateLeads(
  leads: Lead[],
  candidate: { phone?: string; email?: string; companyName?: string },
  excludeId?: string
): Lead[] {
  const normPhone = (candidate.phone ?? '').replace(/\D/g, '').slice(-10);
  const normEmail = (candidate.email ?? '').trim().toLowerCase();
  const normCompany = (candidate.companyName ?? '').trim().toLowerCase();

  return leads.filter((lead) => {
    if (excludeId && lead.id === excludeId) return false;
    const lp = lead.phone.replace(/\D/g, '').slice(-10);
    const le = lead.email.trim().toLowerCase();
    const lc = lead.companyName.trim().toLowerCase();

    if (normPhone.length >= 10 && lp === normPhone) return true;
    if (normEmail && normEmail.includes('@') && le === normEmail) return true;
    if (normCompany.length >= 6 && lc === normCompany) return true;
    return false;
  });
}

export function calculateDashboardMetrics(
  db: CrmDatabase,
  filters?: { branchId?: string; region?: string; monthKey?: string; productId?: string }
): DashboardMetrics {
  const activeMonth = filters?.monthKey && filters.monthKey !== 'all' ? filters.monthKey : '2026-12';
  const prevMonth = (() => {
    const [y, m] = activeMonth.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();

  const matchesBranch = (branchId: string) =>
    !filters?.branchId || filters.branchId === 'all' || branchId === filters.branchId;
  const matchesRegion = (region?: string) =>
    !filters?.region || filters.region === 'all' || !region || region === filters.region;
  const matchesProductOrder = (o: Order) =>
    !filters?.productId || filters.productId === 'all' || o.items.some((i) => i.productId === filters.productId);
  const matchesProductLead = (l: Lead) =>
    !filters?.productId || filters.productId === 'all' || l.productIds.includes(filters.productId);
  const matchesProductQuote = (q: Quotation) =>
    !filters?.productId || filters.productId === 'all' || q.items.some((i) => i.productId === filters.productId);
  const matchesProductMachine = (m: Machine) =>
    !filters?.productId || filters.productId === 'all' || m.productId === filters.productId;

  const orders = db.orders.filter(
    (o) => matchesBranch(o.branchId) && matchesRegion(o.region) && matchesProductOrder(o)
  );
  const leads = db.leads.filter(
    (l) => matchesBranch(l.branchId) && matchesRegion(l.region) && matchesProductLead(l)
  );
  const quotes = db.quotations.filter(
    (q) => matchesBranch(q.branchId) && matchesProductQuote(q)
  );
  const tickets = db.serviceTickets.filter((t) => matchesBranch(t.branchId));
  const machines = db.machines.filter((m) => matchesBranch(m.branchId) && matchesProductMachine(m));
  const spares = db.spareParts.filter((s) => matchesBranch(s.branchId));

  const totalRevenueInr = orders.reduce((sum, o) => sum + o.totalValueInr, 0);
  const monthlySalesInr = orders
    .filter((o) => o.monthKey === activeMonth)
    .reduce((sum, o) => sum + o.totalValueInr, 0);
  const previousMonthSalesInr = orders
    .filter((o) => o.monthKey === prevMonth)
    .reduce((sum, o) => sum + o.totalValueInr, 0);
  const monthOverMonthPct =
    previousMonthSalesInr > 0
      ? Number((((monthlySalesInr - previousMonthSalesInr) / previousMonthSalesInr) * 100).toFixed(1))
      : monthlySalesInr > 0
      ? 100
      : 0;

  const yearPrefix = activeMonth.slice(0, 4);
  const yearlySalesInr = orders
    .filter((o) => o.monthKey.startsWith(yearPrefix))
    .reduce((sum, o) => sum + o.totalValueInr, 0);

  const totalLeads = leads.length;
  const newEnquiries = leads.filter((l) => l.status === 'New').length;
  const qualifiedLeads = leads.filter((l) =>
    ['Qualified', 'Quotation Sent', 'Negotiation', 'Converted'].includes(l.status)
  ).length;
  const highIntentLeads = leads.filter(
    (l) => l.aiScore === 'High Intent' && l.status !== 'Converted' && l.status !== 'Lost'
  ).length;
  const convertedCount = leads.filter((l) => l.status === 'Converted').length;
  const conversionRatePct = totalLeads > 0 ? Number(((convertedCount / totalLeads) * 100).toFixed(1)) : 0;

  const pendingQuotes = quotes.filter((q) => ['Draft', 'Pending Approval', 'Approved', 'Sent'].includes(q.status));
  const pendingQuotationsCount = pendingQuotes.length;
  const pendingQuotationsValueInr = pendingQuotes.reduce((s, q) => s + q.grandTotalInr, 0);

  const outstandingPaymentsInr = orders.reduce(
    (sum, o) => sum + Math.max(0, o.totalValueInr - o.paidAmountInr),
    0
  );

  const openServiceTickets = tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length;
  const criticalServiceTickets = tickets.filter(
    (t) => t.priority === 'Critical' && t.status !== 'Resolved' && t.status !== 'Closed'
  ).length;

  const amcRenewalsDue = machines.filter(
    (m) => m.amcStatus === 'Expiring Soon' || m.amcStatus === 'Expired'
  ).length;
  const amcContractValueInr = machines
    .filter((m) => m.amcStatus === 'Active' || m.amcStatus === 'Expiring Soon')
    .reduce((s, m) => s + (m.amcAnnualValueInr ?? 0), 0);

  const lowStockParts = spares.filter((p) => p.stockQty <= p.minStockQty).length;

  return {
    totalRevenueInr,
    monthlySalesInr,
    previousMonthSalesInr,
    monthOverMonthPct,
    yearlySalesInr,
    totalLeads,
    newEnquiries,
    qualifiedLeads,
    highIntentLeads,
    conversionRatePct,
    pendingQuotationsCount,
    pendingQuotationsValueInr,
    confirmedOrdersCount: orders.length,
    outstandingPaymentsInr,
    openServiceTickets,
    criticalServiceTickets,
    amcRenewalsDue,
    amcContractValueInr,
    totalInstallations: machines.length,
    lowStockParts,
  };
}

export function computeAgentPerformance(db: CrmDatabase) {
  const salesAgents = db.employees.filter((e) =>
    ['sales_executive', 'sales_manager', 'branch_manager'].includes(e.role)
  );

  return salesAgents.map((agent) => {
    const agentCalls = db.calls.filter((c) => c.agentId === agent.id);
    const connectedCalls = agentCalls.filter((c) => c.status === 'Connected');
    const uniqueCustomers = new Set(agentCalls.map((c) => c.companyName)).size;
    const agentLeads = db.leads.filter((l) => l.assignedAgentId === agent.id);
    const qualifiedLeads = agentLeads.filter((l) =>
      ['Qualified', 'Quotation Sent', 'Negotiation', 'Converted'].includes(l.status)
    ).length;
    const pendingLeads = agentLeads.filter((l) => l.status !== 'Converted' && l.status !== 'Lost').length;
    const highIntentPending = agentLeads.filter(
      (l) => l.aiScore === 'High Intent' && l.status !== 'Converted' && l.status !== 'Lost'
    ).length;
    const convertedLeads = agentLeads.filter((l) => l.status === 'Converted').length;
    const agentQuotes = db.quotations.filter((q) => q.assignedAgentId === agent.id);
    const agentOrders = db.orders.filter((o) => o.assignedAgentId === agent.id);
    const revenueInr = agentOrders.reduce((s, o) => s + o.totalValueInr, 0);
    const agentFollowUps = db.followUps.filter((f) => f.assignedAgentId === agent.id);
    const overdueFollowUps = agentFollowUps.filter((f) => f.status === 'Overdue').length;
    const completedFollowUps = agentFollowUps.filter((f) => f.status === 'Completed').length;
    const followUpDisciplinePct =
      agentFollowUps.length > 0
        ? Math.round((completedFollowUps / Math.max(1, completedFollowUps + overdueFollowUps)) * 100)
        : 100;

    return {
      agentId: agent.id,
      name: agent.name,
      designation: agent.designation,
      branchId: agent.branchId,
      monthlyTargetInr: agent.monthlyTargetInr,
      totalCalls: agentCalls.length,
      connectedCalls: connectedCalls.length,
      uniqueCustomers,
      totalLeads: agentLeads.length,
      qualifiedLeads,
      pendingLeads,
      highIntentPending,
      convertedLeads,
      quotationsGenerated: agentQuotes.length,
      revenueInr,
      targetAttainmentPct:
        agent.monthlyTargetInr > 0 ? Math.round((revenueInr / agent.monthlyTargetInr) * 100) : 0,
      conversionRatePct:
        agentLeads.length > 0 ? Number(((convertedLeads / agentLeads.length) * 100).toFixed(1)) : 0,
      overdueFollowUps,
      followUpDisciplinePct,
      visitsThisMonth: agent.visitsThisMonth,
    };
  });
}

export function canAccessModule(
  roles: RoleDefinition[],
  roleKey: RoleKey,
  module: ModuleKey,
  action: 'view' | 'create' | 'edit' | 'approve' | 'export' | 'delete' = 'view'
): boolean {
  const role = roles.find((r) => r.key === roleKey);
  if (!role) return false;
  const perm = role.permissions.find((p) => p.module === module);
  return perm ? perm[action] : false;
}

export function buildCsv(headers: string[], rows: (string | number | undefined | null)[][]): string {
  const escape = (val: string | number | undefined | null) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

export function filterProducts(
  products: Product[],
  query: string,
  category: string
): Product[] {
  const q = query.trim().toLowerCase();
  return products.filter((p) => {
    if (category && category !== 'All' && p.category !== category) return false;
    if (!q) return true;
    return (
      p.model.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.capacity.toLowerCase().includes(q) ||
      p.applications.some((a) => a.toLowerCase().includes(q))
    );
  });
}

export function searchCalls(
  calls: CallRecord[],
  query: string,
  scoreFilter: string
): CallRecord[] {
  const q = query.trim().toLowerCase();
  return calls.filter((c) => {
    if (scoreFilter && scoreFilter !== 'All' && c.aiClassification !== scoreFilter) return false;
    if (!q) return true;
    return (
      c.companyName.toLowerCase().includes(q) ||
      c.contactName.toLowerCase().includes(q) ||
      c.aiSummary.toLowerCase().includes(q) ||
      c.transcript.some((t) => t.text.toLowerCase().includes(q))
    );
  });
}

// --- Multi-Division Isolation Helpers ---
export function getProductDivision(product: Pick<Product, 'category' | 'division'>): 'Construction Machinery' | 'Fire Evacuation Lifts' {
  if (product.division) return product.division;
  return product.category === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery';
}

export function inferDivisionFromText(text: string): 'Construction Machinery' | 'Fire Evacuation Lifts' {
  return /fire\s*evac|fire\s*lift|sfl\s*150|smoke\s*seal|nbc\s*2016|fire\s*noc|evacuation/i.test(text)
    ? 'Fire Evacuation Lifts'
    : 'Construction Machinery';
}

export function getLeadDivision(
  lead: Pick<Lead, 'division' | 'productIds' | 'requirementSummary'>,
  products: Product[]
): 'Construction Machinery' | 'Fire Evacuation Lifts' {
  if (lead.division) return lead.division;
  if (lead.productIds.some((id) => {
    const p = products.find((pr) => pr.id === id);
    return p?.category === 'Fire Evacuation Lifts';
  })) {
    return 'Fire Evacuation Lifts';
  }
  return inferDivisionFromText(lead.requirementSummary);
}

export function getQuoteDivision(
  quote: Pick<Quotation, 'division' | 'items'>,
  products: Product[]
): 'Construction Machinery' | 'Fire Evacuation Lifts' {
  if (quote.division) return quote.division;
  const hasFireLift = quote.items.some((i) => {
    const p = products.find((pr) => pr.id === i.productId || pr.model === i.model);
    return p?.category === 'Fire Evacuation Lifts' || /SFL\s*150/i.test(i.model);
  });
  return hasFireLift ? 'Fire Evacuation Lifts' : 'Construction Machinery';
}

export function getOrderDivision(
  order: Pick<Order, 'division' | 'items'>,
  products: Product[]
): 'Construction Machinery' | 'Fire Evacuation Lifts' {
  if (order.division) return order.division;
  const hasFireLift = order.items.some((i) => {
    const p = products.find((pr) => pr.id === i.productId || pr.model === i.model);
    return p?.category === 'Fire Evacuation Lifts' || /SFL\s*150/i.test(i.model);
  });
  return hasFireLift ? 'Fire Evacuation Lifts' : 'Construction Machinery';
}

export function getDivisionTerms(division: 'Construction Machinery' | 'Fire Evacuation Lifts'): string {
  if (division === 'Fire Evacuation Lifts') {
    return 'IS 15259 / NBC 2016 Part 4 Fire Evacuation Compliance. Includes smoke-sealed landing doors, ATS emergency battery rescue & Fire NOC commissioning checklist. Payment: 35% advance, 55% dispatch readiness, 10% post Fire Dept sign-off.';
  }
  return 'IS 1273 / CE-compliant construction equipment. 30% advance with PO, 60% against dispatch readiness, 10% post erection & load test. Warranty: 12 months from commissioning.';
}

// --- AI IndiaMART Junk Lead Screener ---
const JUNK_PATTERNS: { regex: RegExp; reason: string; weight: number }[] = [
  { regex: /\b(home lift|villa elevator|residential lift|chair lift|bungalow lift)\b/i, reason: 'Residential/home lift enquiry outside industrial product line', weight: 45 },
  { regex: /\b(repair only|spare bolt|second hand|used machine rental|scrap buyer|scrap dealer)\b/i, reason: 'Aftermarket/used/scrap query — not new machinery purchase', weight: 38 },
  { regex: /\b(job|vacancy|resume|internship|hiring|cv|salary)\b/i, reason: 'Recruitment/job seeker submission', weight: 65 },
  { regex: /\b(plastic chair|cement bag|tiles|paint|furniture|bike|scooter|t-shirt|mobile phone|solar panel)\b/i, reason: 'Unrelated product category mismatch', weight: 70 },
  { regex: /\b(test lead|asdf|qwerty|sample test|demo spam)\b/i, reason: 'Synthetic/test spam text', weight: 80 },
];

const COMMERCIAL_PATTERNS: { regex: RegExp; label: string; weight: number }[] = [
  { regex: /\b(spm\s*\d+|sbm\s*\d+|scm\s*\d+|srp\s*\d+|sfl\s*150|spb\s*\d+|smh\s*100|ssb\s*52|ssbs\s*14)\b/i, label: 'Specific Spartan model code', weight: 45 },
  { regex: /\b(hoist|passenger lift|material hoist|bar bend|bar cut|placer boom|gondola|suspended platform|fire evacuation|fire lift|rebar|spiral|stirrup)\b/i, label: 'Industrial machinery keyword match', weight: 30 },
  { regex: /\b(tower|high[- ]?rise|infra|project|contractor|site|tender|boq|gst|floors|meters|ton|tmt)\b/i, label: 'Commercial construction context', weight: 20 },
];

export function screenIndiaMartEnquiry(input: {
  companyName: string;
  contactName: string;
  phone: string;
  message: string;
}): {
  isJunk: boolean;
  confidenceScore: number;
  flagReason: string;
  signals: string[];
  divisionGuess: 'Construction Machinery' | 'Fire Evacuation Lifts';
} {
  const combined = `${input.companyName} ${input.contactName} ${input.message}`;
  const digits = (input.phone || '').replace(/\D/g, '');
  let junkScore = 0;
  let commercialScore = 0;
  const junkReasons: string[] = [];
  const signals: string[] = [];

  for (const p of JUNK_PATTERNS) {
    if (p.regex.test(combined)) {
      junkScore += p.weight;
      junkReasons.push(p.reason);
      signals.push(`Flag: ${p.reason}`);
    }
  }
  for (const c of COMMERCIAL_PATTERNS) {
    if (c.regex.test(combined)) {
      commercialScore += c.weight;
      signals.push(`Match: ${c.label}`);
    }
  }

  if (digits.length < 10) {
    junkScore += 35;
    junkReasons.push('Invalid or incomplete phone number (<10 digits)');
    signals.push('Flag: Incomplete phone number');
  }
  if (!input.message || input.message.trim().length < 10) {
    junkScore += 20;
    junkReasons.push('Vague enquiry message (<10 characters)');
    signals.push('Flag: Very short enquiry text');
  }

  const netJunk = junkScore - commercialScore * 0.8;
  const isJunk = netJunk >= 25;
  const confidenceScore = Math.min(99, Math.max(52, Math.round(isJunk ? 58 + netJunk * 0.5 : 65 + (commercialScore - junkScore) * 0.4)));
  const flagReason = isJunk
    ? junkReasons[0] ?? 'Low commercial relevance for Spartan industrial catalogue'
    : 'Qualified industrial enquiry — ready for sales pipeline';

  return {
    isJunk,
    confidenceScore,
    flagReason,
    signals: signals.length > 0 ? signals : ['Neutral text — manual review recommended'],
    divisionGuess: inferDivisionFromText(combined),
  };
}

// --- Dynamic Lift & Hoist Calculator ---
export interface LiftCalculatorInput {
  division: 'Construction Machinery' | 'Fire Evacuation Lifts';
  buildingHeightM: number;
  floors: number;
  payloadKg: number;
  twinCage?: boolean;
}

export interface LiftCalculatorResult {
  recommendedModel: string;
  productId: string;
  name: string;
  capacityLabel: string;
  mastSectionsNeeded: number;
  tieInCount: number;
  powerRatingKw: number;
  speedMpm: number;
  basePriceInr: number;
  mastAddonInr: number;
  erectionInr: number;
  estimatedTotalInr: number;
  complianceStandard: string;
  rationale: string;
}

export function calculateLiftSpec(input: LiftCalculatorInput): LiftCalculatorResult {
  const heightM = Math.max(15, Math.min(350, Number(input.buildingHeightM) || Number(input.floors) * 3.2 || 60));
  const floors = Math.max(5, Math.round(Number(input.floors) || heightM / 3.2));
  const payload = Math.max(500, Number(input.payloadKg) || 1000);
  const mastSectionsNeeded = Math.ceil(heightM / 1.5);
  const tieInCount = Math.max(2, Math.ceil(heightM / 9));

  if (input.division === 'Fire Evacuation Lifts') {
    const extraHeightM = Math.max(0, heightM - 60);
    const mastAddonInr = Math.round(Math.ceil(extraHeightM / 1.5) * 28500);
    const erectionInr = Math.round(95000 + floors * 1800);
    const basePriceInr = 3650000;
    return {
      recommendedModel: 'SFL 150',
      productId: 'p-sfl150',
      name: 'Fire Evacuation Lift',
      capacityLabel: '1.5 Ton / 16-Person Emergency Rated',
      mastSectionsNeeded,
      tieInCount,
      powerRatingKw: 45,
      speedMpm: 60,
      basePriceInr,
      mastAddonInr,
      erectionInr,
      estimatedTotalInr: basePriceInr + mastAddonInr + erectionInr,
      complianceStandard: 'IS 15259 / NBC 2016 Part 4 Fire Evacuation Spec',
      rationale: `Sized for ${floors} floors (${Math.round(heightM)}m travel) with smoke-sealed landing doors, pressurized shaft compatibility, and battery ATS rescue backup.`,
    };
  }

  let model = 'SPM 100V';
  let productId = 'p-spm100v';
  let name = 'Single Cage Passenger & Material Hoist';
  let capacityLabel = '1.0 Ton / 12-Person Single Cage';
  let basePriceInr = 1850000;
  let powerRatingKw = 22;
  let speedMpm = 30;
  let includedHeightM = 100;

  if (input.twinCage && (payload >= 1800 || heightM >= 150)) {
    model = 'SPM 200-200L';
    productId = 'p-spm200t';
    name = 'Twin Cage Passenger & Material Hoist';
    capacityLabel = '2.0 + 2.0 Ton Twin Cage High-Rise';
    basePriceInr = 4400000;
    powerRatingKw = 66;
    speedMpm = 63;
    includedHeightM = 150;
  } else if (input.twinCage || payload >= 1350 || heightM > 110) {
    model = 'SPM 150-150L';
    productId = 'p-spm150t';
    name = 'Twin Cage Mid-Rise Passenger Hoist';
    capacityLabel = '1.5 + 1.5 Ton Twin Cage Mid-Rise';
    basePriceInr = 3450000;
    powerRatingKw = 44;
    speedMpm = 42;
    includedHeightM = 120;
  }

  const extraHeightM = Math.max(0, heightM - includedHeightM);
  const mastAddonInr = Math.round(Math.ceil(extraHeightM / 1.5) * 19500);
  const erectionInr = Math.round(65000 + tieInCount * 4500);

  return {
    recommendedModel: model,
    productId,
    name,
    capacityLabel,
    mastSectionsNeeded,
    tieInCount,
    powerRatingKw,
    speedMpm,
    basePriceInr,
    mastAddonInr,
    erectionInr,
    estimatedTotalInr: basePriceInr + mastAddonInr + erectionInr,
    complianceStandard: 'IS 1273 / CE Certified Rack-and-Pinion Hoist',
    rationale: `Recommended ${model} for ${Math.round(heightM)}m (${floors} floors) carrying ${payload} kg payload. Requires ${mastSectionsNeeded} standard 1.5m mast sections and ${tieInCount} wall tie-ins.`,
  };
}

// --- Corporate Rate Lock Validator (L&T / Tata / Marquee Accounts) ---
export function checkCorporateRateLock(
  contracts: {
    id: string;
    accountName: string;
    aliases: string[];
    contractCode: string;
    validUntil: string;
    maxDiscountPct: number;
    approverRole: 'super_admin' | 'management';
    lockedRates: Record<string, number>;
    notes: string;
    active: boolean;
  }[],
  customerName: string,
  items: Pick<QuotationItem, 'model' | 'unitPriceInr' | 'discountPct'>[]
): {
  contract: (typeof contracts)[number] | null;
  requiresApproval: boolean;
  violations: string[];
} {
  const norm = (customerName || '').trim().toLowerCase();
  if (!norm) return { contract: null, requiresApproval: false, violations: [] };

  const contract = contracts.find(
    (c) =>
      c.active &&
      (norm.includes(c.accountName.toLowerCase()) ||
        c.aliases.some((alias) => norm.includes(alias.toLowerCase())))
  ) ?? null;

  if (!contract) return { contract: null, requiresApproval: false, violations: [] };

  const violations: string[] = [];
  for (const item of items) {
    const lockedPrice = contract.lockedRates[item.model];
    if (typeof lockedPrice === 'number' && item.unitPriceInr < lockedPrice) {
      violations.push(
        `${item.model}: quoted ${formatInr(item.unitPriceInr)} is below locked contract rate ${formatInr(lockedPrice)}`
      );
    }
    if ((Number(item.discountPct) || 0) > contract.maxDiscountPct) {
      violations.push(
        `${item.model}: ${item.discountPct}% discount exceeds corporate cap of ${contract.maxDiscountPct}%`
      );
    }
  }

  return {
    contract,
    requiresApproval: violations.length > 0,
    violations,
  };
}

