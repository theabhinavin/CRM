import React, { useState } from 'react';
import { Plus, X, AlertCircle, RefreshCw } from 'lucide-react';
import type { ServiceTicket } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

interface ServiceProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
}

const TICKET_STATUSES: ServiceTicket['status'][] = [
  'Open',
  'Assigned',
  'On-Site Visit',
  'Parts Pending',
  'Resolved',
  'Closed',
];

export const ServiceView: React.FC<ServiceProps> = ({ data, ctx, onRefresh }) => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [showCreate, setShowCreate] = useState(false);
  const [machineId, setMachineId] = useState(data.machines[0]?.id ?? '');
  const [priority, setPriority] = useState<ServiceTicket['priority']>('High');
  const [issueType, setIssueType] = useState<ServiceTicket['issueType']>('Breakdown');
  const [assignedTechnicianId, setAssignedTechnicianId] = useState('emp-mahesh');
  const [description, setDescription] = useState('');
  const [formErr, setFormErr] = useState('');

  const techs = data.employees.filter((e) => e.role === 'service_technician' || e.role === 'service_manager');
  const filtered = data.serviceTickets.filter((t) => statusFilter === 'All' || t.status === statusFilter);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!machineId || !description.trim()) {
      setFormErr('Select a machine serial number and describe the issue.');
      return;
    }
    try {
      await api.createServiceTicket({ machineId, priority, issueType, assignedTechnicianId, description }, ctx);
      setShowCreate(false);
      setDescription('');
      await onRefresh();
    } catch (err: any) {
      setFormErr(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Service & Complaint Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track breakdown tickets, SLA deadlines, field technician assignments, and spare parts consumption.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter service tickets by status"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="All">All Statuses</option>
            {TICKET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              setFormErr('');
              setShowCreate(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
          >
            <Plus className="h-4 w-4" />
            Log Ticket
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Ticket / Serial No.</th>
                <th className="py-3 px-3">Customer & Issue</th>
                <th className="py-3 px-3">Priority / Type</th>
                <th className="py-3 px-3">Technician</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">SLA Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-900">{t.ticketNumber}</div>
                    <div className="font-mono text-[11px] text-slate-500">{t.serialNumber}</div>
                  </td>
                  <td className="py-3 px-3 max-w-xs">
                    <div className="font-medium text-slate-900">{t.customerName} · {t.model}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{t.description}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className={`font-medium ${t.priority === 'Critical' ? 'text-[#C8102E]' : t.priority === 'High' ? 'text-amber-700' : 'text-slate-700'}`}>
                      {t.priority}
                    </div>
                    <div className="text-[11px] text-slate-500">{t.issueType}</div>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      aria-label={`Technician for ${t.ticketNumber}`}
                      value={t.assignedTechnicianId ?? ''}
                      onChange={async (e) => {
                        await api.updateServiceTicket(t.id, { assignedTechnicianId: e.target.value, status: 'Assigned' }, ctx);
                        await onRefresh();
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px]"
                    >
                      <option value="">Unassigned</option>
                      {techs.map((tech) => (
                        <option key={tech.id} value={tech.id}>{tech.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      aria-label={`Status for ${t.ticketNumber}`}
                      value={t.status}
                      onChange={async (e) => {
                        await api.updateServiceTicket(t.id, { status: e.target.value }, ctx);
                        await onRefresh();
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium"
                    >
                      {TICKET_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                    {t.slaDueAt.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitTicket} className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Log Service / Breakdown Ticket</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {formErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{formErr}</div>}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Machine (Serial Number) *</label>
                <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                  {data.machines.map((m) => (
                    <option key={m.id} value={m.id}>{m.serialNumber} — {m.model} ({m.customerName})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Priority</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Issue Type</label>
                  <select value={issueType} onChange={(e) => setIssueType(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                    <option value="Breakdown">Breakdown</option>
                    <option value="Preventive Maintenance">Preventive Maintenance</option>
                    <option value="Installation">Installation</option>
                    <option value="Spare Request">Spare Request</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Assign Technician</label>
                <select value={assignedTechnicianId} onChange={(e) => setAssignedTechnicianId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                  {techs.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.designation})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Issue Description *</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-md border border-slate-300 p-2.5" placeholder="Describe fault code, site location, or spare needed..." />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Create Ticket</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const MachinesView: React.FC<ServiceProps> = ({ data, ctx, onRefresh }) => {
  const [amcFilter, setAmcFilter] = useState('All');
  const filtered = data.machines.filter((m) => amcFilter === 'All' || m.amcStatus === amcFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Machine Lifecycle, Warranty & AMC</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Unique serial-number asset registry tracking installations, warranty dates, preventive maintenance, and AMC renewals.
          </p>
        </div>
        <select
          value={amcFilter}
          onChange={(e) => setAmcFilter(e.target.value)}
          aria-label="Filter machines by AMC status"
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="All">All AMC Statuses</option>
          <option value="Active">Active</option>
          <option value="Expiring Soon">Expiring Soon</option>
          <option value="Expired">Expired</option>
        </select>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Serial Number / Model</th>
                <th className="py-3 px-3">Customer & Site</th>
                <th className="py-3 px-3">Warranty Window</th>
                <th className="py-3 px-3">AMC Status</th>
                <th className="py-3 px-3">Health</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-900">{m.serialNumber}</div>
                    <div className="text-[11px] text-slate-500">{m.model} · {m.category}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-slate-900">{m.customerName}</div>
                    <div className="text-[11px] text-slate-500">{m.siteLocation}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-600 tabular-nums">
                    {m.warrantyStart} → {m.warrantyEnd}
                  </td>
                  <td className="py-3 px-3">
                    <div className={`font-medium ${m.amcStatus === 'Active' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {m.amcStatus}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {m.amcAnnualValueInr ? `${formatInr(m.amcAnnualValueInr)}/yr` : '—'} · Ends {m.amcEndDate}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className={m.healthStatus === 'Operational' ? 'text-emerald-700 font-medium' : m.healthStatus === 'Under Service' ? 'text-[#C8102E] font-medium' : 'text-amber-700 font-medium'}>
                      {m.healthStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {m.amcStatus !== 'Active' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.renewAmc(m.id, { newEndDate: '2028-01-13' }, ctx);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Renew AMC
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Next PM {m.nextMaintenanceDate}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const InventoryView: React.FC<ServiceProps> = ({ data, ctx, onRefresh }) => {
  const [lowOnly, setLowOnly] = useState(false);
  const filtered = data.spareParts.filter((s) => !lowOnly || s.stockQty <= s.minStockQty);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Inventory & OEM Spare Parts</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track warehouse quantities, minimum stock thresholds, compatible machine models, and stock movements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLowOnly(!lowOnly)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
            lowOnly
              ? 'border-[#C8102E] bg-[#C8102E]/10 text-[#C8102E]'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertCircle className="h-3.5 w-3.5" />
          Low Stock Only ({data.spareParts.filter((s) => s.stockQty <= s.minStockQty).length})
        </button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">SKU / Spare Part</th>
                <th className="py-3 px-3">Compatible Models</th>
                <th className="py-3 px-3">Warehouse</th>
                <th className="py-3 px-3 text-right">Stock / Min</th>
                <th className="py-3 px-3 text-right">Unit Price</th>
                <th className="py-3 px-4 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((sp) => {
                const isLow = sp.stockQty <= sp.minStockQty;
                return (
                  <tr key={sp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{sp.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{sp.sku} · {sp.category}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{sp.compatibleModels.join(', ')}</td>
                    <td className="py-3 px-3 text-slate-600">{sp.warehouse}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span className={isLow ? 'font-semibold text-[#C8102E]' : 'text-slate-900 font-medium'}>
                        {sp.stockQty}
                      </span>
                      <span className="text-slate-400"> / {sp.minStockQty}</span>
                      {isLow && <div className="text-[10px] text-[#C8102E]">Reorder alert</div>}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatInr(sp.unitPriceInr)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adjustSpareStock(sp.id, -1, ctx);
                          await onRefresh();
                        }}
                        aria-label={`Decrease stock for ${sp.name}`}
                        className="h-7 w-7 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 mr-1"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adjustSpareStock(sp.id, 5, ctx);
                          await onRefresh();
                        }}
                        aria-label={`Restock 5 units of ${sp.name}`}
                        className="h-7 rounded border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        +5
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
