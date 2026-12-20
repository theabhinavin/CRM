import React, { useState } from 'react';
import { Plus, X, Wrench } from 'lucide-react';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

interface PortalProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  customerId: string;
  onRefresh: () => Promise<void>;
}

export const CustomerPortalView: React.FC<PortalProps> = ({ data, ctx, customerId, onRefresh }) => {
  const customer = data.customers.find((c) => c.id === customerId) ?? data.customers[0];
  const machines = data.machines.filter((m) => m.customerId === customer?.id);
  const quotes = data.quotations.filter(
    (q) => q.customerId === customer?.id || q.customerName === customer?.companyName
  );
  const orders = data.orders.filter((o) => o.customerId === customer?.id);
  const tickets = data.serviceTickets.filter((t) => t.customerId === customer?.id);

  const [showTicket, setShowTicket] = useState(false);
  const [machineId, setMachineId] = useState(machines[0]?.id ?? '');
  const [issueType, setIssueType] = useState<'Breakdown' | 'Preventive Maintenance' | 'Spare Request'>('Breakdown');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState('');

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!machineId || !description.trim()) return;
    await api.createServiceTicket({ machineId, issueType, priority: 'High', description }, ctx);
    setShowTicket(false);
    setDescription('');
    setMsg('Service request logged. Our Mumbai service desk has been notified.');
    await onRefresh();
  }

  if (!customer) {
    return <div className="p-8 text-sm text-slate-500">No customer profile linked to this portal session.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-[#C8102E] font-medium">Spartan Customer Self-Service Portal</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">{customer.companyName}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            GSTIN <span className="font-mono">{customer.gstin}</span> · Dedicated Toll-Free Service: <span className="font-mono">1800 3000 0150</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMachineId(machines[0]?.id ?? '');
            setShowTicket(true);
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
        >
          <Plus className="h-4 w-4" />
          Raise Service Request
        </button>
      </div>

      {msg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Active Fleet</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1 tabular-nums">{machines.length}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Open Service Tickets</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Active Quotations</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1 tabular-nums">{quotes.length}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Pending Invoice Balance</div>
          <div className="font-mono text-2xl font-semibold text-[#C8102E] mt-1 tabular-nums">
            {formatInr(customer.outstandingPaymentInr, true)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">Your Purchased Machinery, Warranty & AMC</div>
          <div className="divide-y divide-slate-100">
            {machines.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{m.model}</div>
                  <div className="font-mono text-[11px] text-slate-500">{m.serialNumber}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{m.siteLocation}</div>
                </div>
                <div className="text-right">
                  <div className={m.amcStatus === 'Active' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                    AMC: {m.amcStatus}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">Warranty till {m.warrantyEnd}</div>
                </div>
              </div>
            ))}
            {machines.length === 0 && <div className="p-5 text-slate-500">No machines registered yet.</div>}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">Your Service Requests</div>
          <div className="divide-y divide-slate-100">
            {tickets.map((t) => (
              <div key={t.id} className="p-4 space-y-1">
                <div className="flex justify-between font-medium text-slate-900">
                  <span className="font-mono">{t.ticketNumber} · {t.model}</span>
                  <span className="text-[#C8102E]">{t.status}</span>
                </div>
                <p className="text-slate-600">{t.description}</p>
                <div className="text-[11px] text-slate-400">Type: {t.issueType} · SLA {t.slaDueAt.slice(0, 10)}</div>
              </div>
            ))}
            {tickets.length === 0 && <div className="p-5 text-slate-500">No service requests logged.</div>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">Quotations</div>
          <div className="divide-y divide-slate-100">
            {quotes.map((q) => (
              <div key={q.id} className="p-4 flex justify-between">
                <div>
                  <div className="font-mono font-medium text-slate-900">{q.quoteNumber}</div>
                  <div className="text-[11px] text-slate-500">{q.items.map((i) => i.model).join(', ')} · {q.status}</div>
                </div>
                <div className="font-mono font-semibold text-slate-900">{formatInr(q.grandTotalInr)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-slate-900">Orders & Invoices</div>
          <div className="divide-y divide-slate-100">
            {orders.map((o) => (
              <div key={o.id} className="p-4 flex justify-between">
                <div>
                  <div className="font-mono font-medium text-slate-900">{o.orderNumber}</div>
                  <div className="text-[11px] text-slate-500">PO {o.poNumber} · {o.stage}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-semibold text-slate-900">{formatInr(o.totalValueInr)}</div>
                  <div className="text-[11px] text-slate-500">Paid {formatInr(o.paidAmountInr)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {showTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitRequest} className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Wrench className="h-4 w-4 text-[#C8102E]" />
                Raise Service / Spare Request
              </div>
              <button type="button" onClick={() => setShowTicket(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Select Machine</label>
                <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                  {machines.map((m) => <option key={m.id} value={m.id}>{m.serialNumber} — {m.model}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Request Type</label>
                <select value={issueType} onChange={(e) => setIssueType(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                  <option value="Breakdown">Breakdown / Repair</option>
                  <option value="Preventive Maintenance">Preventive Maintenance</option>
                  <option value="Spare Request">Spare Parts Request</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description *</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-md border border-slate-300 p-2.5" placeholder="Describe the machine symptom or spare part needed..." />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowTicket(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Submit Request</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
