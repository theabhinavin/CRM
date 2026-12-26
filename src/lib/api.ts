import type { CrmDatabase, DashboardMetrics, RoleKey } from '../types';

export interface BootstrapPayload extends CrmDatabase {
  metrics: DashboardMetrics;
  agentPerformance: {
    agentId: string;
    name: string;
    designation: string;
    branchId: string;
    monthlyTargetInr: number;
    totalCalls: number;
    connectedCalls: number;
    uniqueCustomers: number;
    totalLeads: number;
    qualifiedLeads: number;
    pendingLeads: number;
    highIntentPending: number;
    convertedLeads: number;
    quotationsGenerated: number;
    revenueInr: number;
    targetAttainmentPct: number;
    conversionRatePct: number;
    overdueFollowUps: number;
    followUpDisciplinePct: number;
    visitsThisMonth: number;
  }[];
  hasAiProviderKey: boolean;
}

export interface ApiContext {
  actorId: string;
  role: RoleKey;
}

async function request<T>(url: string, options: RequestInit = {}, ctx?: ApiContext): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (ctx) {
    headers['x-spartan-actor-id'] = ctx.actorId;
    headers['x-spartan-role'] = ctx.role;
  }
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || 'Unexpected server response' };
  }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      data?: any;
    };
    err.status = res.status;
    err.data = json;
    throw err;
  }
  return json as T;
}

export const api = {
  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),
  getDashboardLayout: (ctx: ApiContext) => request<{ layout: any }>('/api/dashboard-layout', {}, ctx),
  saveDashboardLayout: (layout: any, ctx: ApiContext) => request<{ ok: boolean }>('/api/dashboard-layout', { method: 'PUT', body: JSON.stringify({ layout }) }, ctx),
  createLead: (body: any, ctx: ApiContext) =>
    request<{ lead: any }>('/api/leads', { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateLead: (id: string, body: any, ctx: ApiContext) =>
    request<{ lead: any }>(`/api/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  convertLead: (id: string, body: any, ctx: ApiContext) =>
    request<{ lead: any; customer: any }>(`/api/leads/${id}/convert`, { method: 'POST', body: JSON.stringify(body) }, ctx),
  createFollowUp: (body: any, ctx: ApiContext) =>
    request<{ followUp: any }>('/api/followups', { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateFollowUp: (id: string, body: any, ctx: ApiContext) =>
    request<{ followUp: any }>(`/api/followups/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  createCustomer: (body: any, ctx: ApiContext) =>
    request<{ customer: any }>('/api/customers', { method: 'POST', body: JSON.stringify(body) }, ctx),
  createProduct: (body: any, ctx: ApiContext) =>
    request<{ product: any }>('/api/products', { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateProduct: (id: string, body: any, ctx: ApiContext) =>
    request<{ product: any }>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  createQuotation: (body: any, ctx: ApiContext) =>
    request<{ quotation: any }>('/api/quotations', { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateQuotation: (id: string, body: any, ctx: ApiContext) =>
    request<{ quotation: any }>(`/api/quotations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  convertQuoteToOrder: (id: string, body: any, ctx: ApiContext) =>
    request<{ order: any; quotation: any }>(`/api/quotations/${id}/convert-to-order`, { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateOrder: (id: string, body: any, ctx: ApiContext) =>
    request<{ order: any }>(`/api/orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  createServiceTicket: (body: any, ctx: ApiContext) =>
    request<{ ticket: any }>('/api/service-tickets', { method: 'POST', body: JSON.stringify(body) }, ctx),
  updateServiceTicket: (id: string, body: any, ctx: ApiContext) =>
    request<{ ticket: any }>(`/api/service-tickets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  renewAmc: (machineId: string, body: any, ctx: ApiContext) =>
    request<{ machine: any }>(`/api/machines/${machineId}/renew-amc`, { method: 'PATCH', body: JSON.stringify(body) }, ctx),
  adjustSpareStock: (spareId: string, delta: number, ctx: ApiContext) =>
    request<{ sparePart: any }>(`/api/spare-parts/${spareId}`, { method: 'PATCH', body: JSON.stringify({ delta }) }, ctx),
  registerDealer: (body: any, ctx: ApiContext) =>
    request<{ dealer: any }>('/api/dealers', { method: 'POST', body: JSON.stringify(body) }, ctx),
  logCall: (body: any, ctx: ApiContext) =>
    request<{ call: any }>('/api/calls', { method: 'POST', body: JSON.stringify(body) }, ctx),
  analyzeCall: (body: any, ctx: ApiContext) =>
    request<{ call: any; analysis: any }>('/api/ai/analyze-call', { method: 'POST', body: JSON.stringify(body) }, ctx),
  askAssistant: (
    body: { message: string; history: { role: 'user' | 'assistant'; text: string }[]; preferredLanguage: 'auto' | 'hinglish' | 'hi' | 'en' },
    ctx: ApiContext
  ) =>
    request<{
      reply: string;
      languageDetected: string;
      usedTools: string[];
      actions: {
        navigate?: { module: any; entityId?: string; label: string };
        mutated?: boolean;
      }[];
      dataSnippet?: { title: string; items: { label: string; value: string }[] };
    }>('/api/ai/assistant', { method: 'POST', body: JSON.stringify(body) }, ctx),
  synthesizeVoice: (body: { text: string; language?: string }, ctx: ApiContext) =>
    request<{ audioBase64: string; mimeType: string }>('/api/ai/tts', { method: 'POST', body: JSON.stringify(body) }, ctx),
  markNotificationsRead: () => request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  screenIndiaMartLead: (
    body: { companyName: string; contactName: string; phone: string; city: string; message: string },
    ctx: ApiContext
  ) =>
    request<{ isJunk: boolean; entry?: any; lead?: any; screening: any }>(
      '/api/leads/indiamart/screen',
      { method: 'POST', body: JSON.stringify(body) },
      ctx
    ),
  promoteQuarantinedLead: (id: string, ctx: ApiContext) =>
    request<{ lead: any; entry: any }>(`/api/leads/indiamart/${id}/promote`, { method: 'POST' }, ctx),
  discardQuarantinedLead: (id: string, ctx: ApiContext) =>
    request<{ entry: any }>(`/api/leads/indiamart/${id}/discard`, { method: 'POST' }, ctx),
  syncTallyPayment: (
    body: {
      orderId: string;
      voucherNumber: string;
      ledgerName: string;
      amountInr: number;
      paymentStatus: 'Paid' | 'Partial' | 'Pending' | 'Overdue';
      dueDate?: string;
      notes?: string;
    },
    ctx: ApiContext
  ) =>
    request<{ order: any; syncEntry: any; notification: any }>(
      '/api/integrations/tally/sync',
      { method: 'POST', body: JSON.stringify(body) },
      ctx
    ),
  resetSeed: (ctx: ApiContext) => request<{ ok: boolean }>('/api/admin/reset-seed', { method: 'POST' }, ctx),
};