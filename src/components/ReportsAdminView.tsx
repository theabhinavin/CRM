import React, { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';

interface ReportsProps {
  data: BootstrapPayload;
}

export const ReportsView: React.FC<ReportsProps> = ({ data }) => {
  const reports = [
    { key: 'sales', title: 'Sales & Revenue Ledger', desc: 'All confirmed orders, PO numbers, regions, payment collections, and pending balances.', count: `${data.orders.length} orders` },
    { key: 'leads', title: 'Lead Conversion & Pipeline', desc: 'Full enquiry records with sources, branch assignment, AI intent classification, and values.', count: `${data.leads.length} leads` },
    { key: 'agents', title: 'Sales Executive Performance', desc: 'Call volumes, connected calls, conversions, revenue, and monthly target attainment.', count: `${data.agentPerformance.length} executives` },
    { key: 'amc', title: 'AMC & Warranty Renewals', desc: 'Serial-tracked machinery fleet, AMC statuses, expiry dates, and annual contract values.', count: `${data.machines.length} machines` },
    { key: 'inventory', title: 'Inventory & Spare Parts Valuation', desc: 'Warehouse stock balances, minimum reorder thresholds, and compatible models.', count: `${data.spareParts.length} SKUs` },
  ];

  return (
    <div className="space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports & Analytics Exports</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Download real-time CSV extracts directly generated from the live CRM database.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((r) => (
          <div key={r.key} className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono text-slate-400">{r.count}</div>
              <h2 className="text-base font-semibold text-slate-900 mt-1">{r.title}</h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{r.desc}</p>
            </div>
            <div className="mt-5 pt-3 border-t border-slate-100">
              <a
                href={`/api/reports/export?type=${r.key}`}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface AdminProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
}

export const AdminView: React.FC<AdminProps> = ({ data, ctx, onRefresh }) => {
  const [tab, setTab] = useState<'rbac' | 'audit' | 'architecture'>('rbac');
  const [resetMsg, setResetMsg] = useState('');

  async function handleReset() {
    setResetMsg('');
    try {
      await api.resetSeed(ctx);
      await onRefresh();
      setResetMsg('Demo dataset restored to initial Spartan India seed records.');
    } catch (err: any) {
      setResetMsg(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Roles, Security & Audit Trail</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Granular role-based access control matrix, action audit logs, and integration readiness status.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
          <button type="button" onClick={() => setTab('rbac')} className={`rounded px-3 py-1.5 font-medium ${tab === 'rbac' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Permission Matrix</button>
          <button type="button" onClick={() => setTab('audit')} className={`rounded px-3 py-1.5 font-medium ${tab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Audit Logs ({data.auditLogs.length})</button>
          <button type="button" onClick={() => setTab('architecture')} className={`rounded px-3 py-1.5 font-medium ${tab === 'architecture' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>Integrations</button>
        </div>
      </div>

      {tab === 'rbac' && (
        <div className="space-y-4">
          {data.roles.map((role) => (
            <div key={role.key} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{role.label}</h2>
                  <p className="text-[11px] text-slate-500">{role.description}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-500">Scope: {role.scope}</span>
              </div>
              <div className="p-4 flex flex-wrap gap-x-5 gap-y-2 text-[11px]">
                {role.permissions
                  .filter((p) => p.view)
                  .map((p) => (
                    <div key={p.module} className="text-slate-700">
                      <span className="font-semibold text-slate-900 capitalize">{p.module}:</span>{' '}
                      {[
                        p.view && 'View',
                        p.create && 'Create',
                        p.edit && 'Edit',
                        p.approve && 'Approve',
                        p.export && 'Export',
                        p.delete && 'Delete',
                      ]
                        .filter(Boolean)
                        .join('/')}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">Actor / Role</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">{a.timestamp.slice(0, 19).replace('T', ' ')}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{a.actorName}</div>
                      <div className="text-[11px] text-slate-500">{a.actorRole}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">{a.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'architecture' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
            {[
              { name: 'AI Intelligence & Voice (Spartan AI)', state: 'Integrated via server-side Gemini API', note: 'Function-calling assistant, Hinglish/Hindi/English Kore TTS voice, and call audio transcription.' },
              { name: 'Persistent Relational Store & Migrations', state: 'Active (atomic JSON store + PostgreSQL DDL)', note: 'Full PostgreSQL schema migration included at migrations/001_initial_schema.sql.' },
              { name: 'Telephony / VoIP SIP Recording', state: 'Integration layer ready', note: 'Configure Exotel / Knowlarity / Twilio webhook credentials in production server env for carrier-level call recording.' },
              { name: 'WhatsApp Business & IndiaMART Leads', state: 'API ingestion ready', note: 'Route incoming campaign webhooks to POST /api/leads with source="WhatsApp" or "IndiaMART".' },
            ].map((item) => (
              <div key={item.name} className="p-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{item.name}</div>
                  <div className="text-slate-600 mt-0.5">{item.note}</div>
                </div>
                <span className="font-medium text-slate-700">{item.state}</span>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Restore Initial Demo Data</h3>
              <p className="text-xs text-slate-500 mt-0.5">Resets leads, quotations, orders, calls, and service tickets to default Spartan India seed records.</p>
              {resetMsg && <p className="text-xs font-medium text-emerald-700 mt-2">{resetMsg}</p>}
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Seed Data
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
