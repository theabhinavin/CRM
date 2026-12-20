import React, { useMemo, useState } from 'react';
import { Search, Plus, X, ArrowLeft } from 'lucide-react';
import type { Customer, ModuleKey } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatDuration, formatInr } from '../lib/crmLogic';

interface CustomersViewProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  initialCustomerId?: string;
  onRefresh: () => Promise<void>;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  data,
  ctx,
  initialCustomerId,
  onRefresh,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initialCustomerId ?? null);
  const [showAdd, setShowAdd] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [branchId, setBranchId] = useState('b-mum');
  const [billingAddress, setBillingAddress] = useState('');
  const [formErr, setFormErr] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.customers.filter((c) => {
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q) ||
        c.industrySegment.toLowerCase().includes(q) ||
        c.contacts.some((ct) => ct.name.toLowerCase().includes(q) || ct.phone.includes(q))
      );
    });
  }, [data.customers, query]);

  const activeCustomer: Customer | null = selectedId
    ? data.customers.find((c) => c.id === selectedId) ?? null
    : null;

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!companyName.trim() || !phone.trim()) {
      setFormErr('Company name and phone number are required.');
      return;
    }
    try {
      const res = await api.createCustomer(
        { companyName, gstin, contactName, phone, email, branchId, billingAddress },
        ctx
      );
      setShowAdd(false);
      setCompanyName('');
      setGstin('');
      setContactName('');
      setPhone('');
      setEmail('');
      setBillingAddress('');
      await onRefresh();
      setSelectedId(res.customer.id);
    } catch (err: any) {
      setFormErr(err.message);
    }
  }

  if (activeCustomer) {
    const orders = data.orders.filter((o) => o.customerId === activeCustomer.id);
    const quotes = data.quotations.filter(
      (q) => q.customerId === activeCustomer.id || q.customerName === activeCustomer.companyName
    );
    const machines = data.machines.filter((m) => m.customerId === activeCustomer.id);
    const tickets = data.serviceTickets.filter((t) => t.customerId === activeCustomer.id);
    const calls = data.calls.filter(
      (c) => c.customerId === activeCustomer.id || c.companyName === activeCustomer.companyName
    );
    const owner = data.employees.find((e) => e.id === activeCustomer.assignedAgentId);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Customers
            </button>
            <h1 className="text-2xl font-semibold text-slate-900">{activeCustomer.companyName}</h1>
            <p className="text-xs text-slate-500 mt-1">
              GSTIN <span className="font-mono text-slate-700">{activeCustomer.gstin || 'Pending'}</span> · {activeCustomer.industrySegment} · {activeCustomer.region} Region · Owner: {owner?.name ?? 'Unassigned'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('quotations')}
              className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
            >
              New Quotation
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">Lifetime Purchased</div>
            <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {formatInr(activeCustomer.totalPurchasedInr, true)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Outstanding Payment</div>
            <div className={`font-mono text-xl font-semibold tabular-nums mt-1 ${activeCustomer.outstandingPaymentInr > 0 ? 'text-[#C8102E]' : 'text-emerald-700'}`}>
              {formatInr(activeCustomer.outstandingPaymentInr, true)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Machines Owned</div>
            <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">{machines.length}</div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Open Service Tickets</div>
            <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
              {tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed').length}
            </div>
          </div>
        </div>

        {/* AI Consolidated Insights (Traceable!) */}
        {activeCustomer.consolidatedInsights && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">AI Consolidated Customer Intelligence</h2>
              <span className="text-[11px] font-mono text-slate-400">
                Updated {activeCustomer.consolidatedInsights.lastUpdated.slice(0, 10)}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{activeCustomer.consolidatedInsights.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              {activeCustomer.consolidatedInsights.facts.map((fact, idx) => (
                <div key={idx} className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="text-[11px] text-slate-500">
                    {fact.field} · <span className="font-mono">{fact.callId} @ {formatDuration(fact.timestampSec)}</span>
                  </div>
                  <div className="font-semibold text-slate-900 mt-1">{fact.value}</div>
                  <div className="text-[11px] text-slate-600 mt-1 italic">"{fact.excerpt}"</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Contacts & Addresses */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-slate-900">Contacts & Site Locations</h2>
            <div className="space-y-2.5">
              {activeCustomer.contacts.map((ct) => (
                <div key={ct.id} className="flex justify-between border-b border-slate-100 pb-2.5">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {ct.name} {ct.isDecisionMaker && <span className="text-[#C8102E] font-medium">· Decision Maker</span>}
                    </div>
                    <div className="text-slate-500">{ct.designation} · {ct.email}</div>
                  </div>
                  <div className="font-mono text-slate-700">{ct.phone}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <div className="text-slate-500 font-medium mb-1">Billing Address</div>
                <p className="text-slate-700">{activeCustomer.billingAddress}</p>
              </div>
              <div>
                <div className="text-slate-500 font-medium mb-1">Active Sites</div>
                <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                  {activeCustomer.siteLocations.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Machine Ownership */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Owned Machinery & AMC</h2>
              <button type="button" onClick={() => onNavigate('machines')} className="text-xs font-medium text-[#C8102E] hover:underline">
                View All
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {machines.length === 0 ? (
                <div className="p-5 text-slate-500">No serial-tracked machines assigned yet.</div>
              ) : (
                machines.map((m) => (
                  <div key={m.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{m.model}</div>
                      <div className="font-mono text-[11px] text-slate-500">{m.serialNumber}</div>
                      <div className="text-[11px] text-slate-500">{m.siteLocation}</div>
                    </div>
                    <div className="text-right">
                      <div className={m.amcStatus === 'Active' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                        AMC {m.amcStatus}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">Ends {m.amcEndDate}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Orders, Quotes & Calls */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-900">Orders ({orders.length})</div>
            <div className="divide-y divide-slate-100">
              {orders.map((o) => (
                <div key={o.id} className="px-4 py-3 flex justify-between">
                  <div>
                    <div className="font-mono font-medium text-slate-900">{o.orderNumber}</div>
                    <div className="text-[11px] text-slate-500">{o.stage} · {o.orderDate}</div>
                  </div>
                  <div className="font-mono font-medium text-slate-900 tabular-nums">{formatInr(o.totalValueInr, true)}</div>
                </div>
              ))}
              {orders.length === 0 && <div className="p-4 text-slate-500">No orders yet.</div>}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-900">Quotations ({quotes.length})</div>
            <div className="divide-y divide-slate-100">
              {quotes.map((q) => (
                <div key={q.id} className="px-4 py-3 flex justify-between">
                  <div>
                    <div className="font-mono font-medium text-slate-900">{q.quoteNumber}</div>
                    <div className="text-[11px] text-slate-500">{q.status} · Rev {q.revision}</div>
                  </div>
                  <div className="font-mono font-medium text-slate-900 tabular-nums">{formatInr(q.grandTotalInr, true)}</div>
                </div>
              ))}
              {quotes.length === 0 && <div className="p-4 text-slate-500">No quotations yet.</div>}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-slate-900">Call History ({calls.length})</div>
            <div className="divide-y divide-slate-100">
              {calls.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => onNavigate('calls', c.id)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50"
                >
                  <div className="flex justify-between font-medium text-slate-900">
                    <span>{c.language} · {formatDuration(c.durationSec)}</span>
                    <span className="font-mono text-[11px] text-slate-500">{c.dateTime.slice(0, 10)}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{c.aiSummary}</p>
                </button>
              ))}
              {calls.length === 0 && <div className="p-4 text-slate-500">No calls recorded.</div>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Customer 360° Directory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Unified view of GSTIN records, contacts, machinery ownership, payments, and AI call insights.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormErr('');
            setShowAdd(true);
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search company, GSTIN, contact..."
          aria-label="Search customers"
          className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs focus:border-[#C8102E] focus:outline-none"
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Company & GSTIN</th>
                <th className="py-3 px-3">Primary Contact</th>
                <th className="py-3 px-3">Region / Segment</th>
                <th className="py-3 px-3 text-right">Machines</th>
                <th className="py-3 px-3 text-right">Lifetime Value</th>
                <th className="py-3 px-4 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cust) => {
                const contact = cust.contacts[0];
                const machineCount = data.machines.filter((m) => m.customerId === cust.id).length;
                return (
                  <tr
                    key={cust.id}
                    onClick={() => setSelectedId(cust.id)}
                    className="hover:bg-slate-50/80 cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 hover:text-[#C8102E]">{cust.companyName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{cust.gstin}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-900">{contact?.name ?? '—'}</div>
                      <div className="font-mono text-[11px] text-slate-500">{contact?.phone ?? ''}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <div>{cust.region}</div>
                      <div className="text-[11px] text-slate-400">{cust.industrySegment}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{machineCount}</td>
                    <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-slate-900">
                      {formatInr(cust.totalPurchasedInr, true)}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono font-medium tabular-nums ${cust.outstandingPaymentInr > 0 ? 'text-[#C8102E]' : 'text-emerald-700'}`}>
                      {formatInr(cust.outstandingPaymentInr, true)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddCustomer} className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Add Customer Account</h2>
              <button type="button" onClick={() => setShowAdd(false)} aria-label="Close modal" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {formErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{formErr}</div>}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Company Name *</label>
                <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">GSTIN</label>
                  <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Branch</label>
                  <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-2 bg-white">
                    {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Primary Contact</label>
                  <input value={contactName} onChange={(e) => setContactName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone *</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Billing Address</label>
                <textarea rows={2} value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} className="w-full rounded-md border border-slate-300 p-2.5" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowAdd(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Create Customer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
