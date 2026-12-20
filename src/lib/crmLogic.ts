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
