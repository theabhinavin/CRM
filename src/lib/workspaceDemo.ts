import type { BootstrapPayload } from './api';
import type { Employee } from '../types';
import { calculateDashboardMetrics, computeAgentPerformance } from './crmLogic';

export type Transfers = Record<string, { from: string; to: string }>;

export function withTransfers(db: BootstrapPayload, transfers: Transfers) {
  const leads = db.leads.map((l) => {
    const transfer = transfers[l.id];
    return transfer && transfer.from === l.assignedAgentId ? { ...l, assignedAgentId: transfer.to } : l;
  });
  const followUps = db.followUps.map((f) => {
    const t = f.leadId && transfers[f.leadId];
    return t && f.status !== 'Completed' && t.from === f.assignedAgentId
      ? { ...f, assignedAgentId: t.to }
      : f;
  });
  const next = { ...db, leads, followUps };
  return { ...next, agentPerformance: computeAgentPerformance(next) };
}

// Only a visual scope preview. The server still supplies the shared demo dataset.
export function previewScope(db: BootstrapPayload, actor?: Employee): BootstrapPayload {
  if (!actor || !['sales_executive', 'branch_manager'].includes(actor.role)) return db;
  const own = actor.role === 'sales_executive';
  const allowed = (r: { branchId: string; assignedAgentId: string }) =>
    own ? r.assignedAgentId === actor.id : r.branchId === actor.branchId;
  const leads = db.leads.filter(allowed);
  const customers = db.customers.filter(allowed);
  const orders = db.orders.filter(allowed);
  const team = db.employees.filter((e) => (own ? e.id === actor.id : e.branchId === actor.branchId));
  const next = {
    ...db,
    leads,
    customers,
    orders,
    calls: db.calls.filter((c) => (own ? c.agentId === actor.id : c.branchId === actor.branchId)),
    quotations: db.quotations.filter(allowed),
    followUps: db.followUps.filter((f) => team.some((e) => e.id === f.assignedAgentId)),
    machines: db.machines.filter((m) => customers.some((c) => c.id === m.customerId)),
    serviceTickets: db.serviceTickets.filter((t) => t.branchId === actor.branchId),
    spareParts: db.spareParts.filter((s) => s.branchId === actor.branchId),
    notifications: db.notifications.filter((n) => n.recipientAgentId === actor.id),
    quarantinedLeads: [],
    dealers: [],
    activities: [],
    auditLogs: [],
    tallySyncLogs: db.tallySyncLogs?.filter((t) => orders.some((o) => o.id === t.orderId)),
  };
  return {
    ...next,
    metrics: calculateDashboardMetrics(next),
    agentPerformance: computeAgentPerformance({ ...next, employees: team }),
  };
}
