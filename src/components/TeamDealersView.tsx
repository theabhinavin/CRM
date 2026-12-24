import React, { useState } from 'react';
import { Plus, X, MapPin } from 'lucide-react';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

interface TeamDealersViewProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
}

export const TeamDealersView: React.FC<TeamDealersViewProps> = ({ data, ctx, onRefresh }) => {
  const [tab, setTab] = useState<'dealers' | 'employees' | 'daily'>('dealers');
  const [showRegister, setShowRegister] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState<'West' | 'North' | 'South' | 'East'>('West');
  const [territory, setTerritory] = useState('');
  const [annualTargetInr, setAnnualTargetInr] = useState('12000000');
  const [formErr, setFormErr] = useState('');

  async function handleRegisterDealer(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!companyName.trim() || !contactPerson.trim()) {
      setFormErr('Company name and contact person are required.');
      return;
    }
    try {
      await api.registerDealer(
        { companyName, contactPerson, phone, email, city, region, territory, annualTargetInr: Number(annualTargetInr) },
        ctx
      );
      setShowRegister(false);
      setCompanyName('');
      setContactPerson('');
      await onRefresh();
    } catch (err: any) {
      setFormErr(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dealers & Field Workforce</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Territory allocations, dealer commissions, sales targets, field visits, and consented GPS check-ins.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab('dealers')}
              className={`rounded px-3 py-1.5 font-medium transition-colors ${tab === 'dealers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Dealers ({data.dealers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('employees')}
              className={`rounded px-3 py-1.5 font-medium transition-colors ${tab === 'employees' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Employees ({data.employees.length})
            </button>
            <button type="button" aria-pressed={tab === 'daily'} onClick={() => setTab('daily')}
              className="rounded px-3 py-1.5 font-medium aria-pressed:bg-white aria-pressed:shadow-sm">
              Daily Activity & Leaderboard
            </button>
          </div>
          {tab === 'dealers' && (
            <button
              type="button"
              onClick={() => setShowRegister(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
            >
              <Plus className="h-4 w-4" />
              Register Dealer
            </button>
          )}
        </div>
      </div>

      {tab === 'daily' ? <Leaderboard data={data} /> : tab === 'dealers' ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="py-3 px-4">Dealer / Contact</th>
                  <th className="py-3 px-3">Territory & Region</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Commission / Tier</th>
                  <th className="py-3 px-4 text-right">Sales vs Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dealers.map((d) => {
                  const pct = d.annualTargetInr > 0 ? Math.round((d.achievedSalesInr / d.annualTargetInr) * 100) : 0;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{d.companyName}</div>
                        <div className="text-[11px] text-slate-500">{d.contactPerson} · <span className="font-mono">{d.phone}</span></div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div>{d.territory}</div>
                        <div className="text-[11px] text-slate-500">{d.city} · {d.region} Region</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={d.verificationStatus === 'Verified' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {d.verificationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {d.commissionPct}% · {d.discountTierPct}% off
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-mono font-medium text-slate-900 tabular-nums">
                          {formatInr(d.achievedSalesInr, true)} / {formatInr(d.annualTargetInr, true)} ({pct}%)
                        </div>
                        <div className="text-[11px] text-slate-500">{d.activeEnquiries} active enquiries</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3">Department / Branch</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Visits (Mo)</th>
                  <th className="py-3 px-4">Last Field Check-In (Consent)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.employees.filter((e) => e.role !== 'customer').map((e) => {
                  const branch = data.branches.find((b) => b.id === e.branchId);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{e.name}</div>
                        <div className="text-[11px] text-slate-500">{e.designation} · {e.email}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div>{e.department}</div>
                        <div className="text-[11px] text-slate-500">{branch?.name ?? e.branchId}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={e.status === 'On Field' ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                          {e.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">{e.visitsThisMonth}</td>
                      <td className="py-3 px-4 text-[11px] text-slate-600">
                        {e.lastCheckIn ? (
                          <div className="flex items-start gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#C8102E] shrink-0 mt-0.5" />
                            <div>
                              <div className="text-slate-800">{e.lastCheckIn.location}</div>
                              <div className="font-mono text-slate-400">{e.lastCheckIn.timestamp.slice(0, 16).replace('T', ' ')}</div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No field check-in recorded</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleRegisterDealer} className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Register Dealer / Distributor</h2>
              <button type="button" onClick={() => setShowRegister(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {formErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{formErr}</div>}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Company Name *</label>
                <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Contact Person *</label>
                  <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">City</label>
                  <input value={city} onChange={(e) => setCity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Region</label>
                  <select value={region} onChange={(e) => setRegion(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                    <option value="West">West</option>
                    <option value="South">South</option>
                    <option value="North">North</option>
                    <option value="East">East</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Territory Allocation</label>
                <input value={territory} onChange={(e) => setTerritory(e.target.value)} placeholder="e.g. Rajasthan & MP" className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Annual Target (₹)</label>
                <input type="number" value={annualTargetInr} onChange={(e) => setAnnualTargetInr(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowRegister(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Submit Registration</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

function Leaderboard({ data }: { data: BootstrapPayload }) {
  const months = [...new Set(data.orders.map(o=>o.monthKey))].sort().reverse();
  const [month,setMonth] = useState(months[0] ?? '');
  const [rank,setRank] = useState('Target');
  const reps = data.employees.filter(e => e.role === 'sales_executive')
    .map(rep => {
      const own = data.leads.filter(l=>l.assignedAgentId===rep.id);
      const amount = data.orders.filter(o=>o.assignedAgentId===rep.id && o.monthKey===month)
        .reduce((sum,o)=>sum+o.totalValueInr,0);
      const pct = rep.monthlyTargetInr ? Math.round(100*amount/rep.monthlyTargetInr) : 0;
      const calls = data.calls.filter(c=>c.agentId===rep.id && c.dateTime.startsWith(month)).length;
      const pending = data.followUps.filter(f=>f.assignedAgentId===rep.id && f.status!=='Completed').length;
      const conversion = own.length ? Math.round(100*own.filter(l=>l.status==='Converted').length/own.length) : 0;
      return {rep, amount, stats:[pct,rep.visitsThisMonth,calls,pending,conversion]};
    }).sort((a,b)=>rank==='Target'? b.stats[0]-a.stats[0] : b.stats[4]-a.stats[4]);
  return <section className="space-y-3 text-xs">
    <div className="flex gap-3 flex-wrap items-center">
      <select aria-label="Leaderboard month" className="p-2 border rounded" value={month} onChange={e=>setMonth(e.target.value)}>{months.map(m=><option key={m}>{m}</option>)}</select>
      <select aria-label="Rank by" className="p-2 border rounded" value={rank} onChange={e=>setRank(e.target.value)}><option>Target</option><option>Conversion</option></select>
      <p>Month applies to orders and calls. Conversion uses all assigned leads.</p>
    </div>
    {reps.map(({rep, amount, stats: [pct, sites, calls, pending, conversion]}, i) => {
      const good = pct >= 80 && pending <= 4;
      const metrics: [string, string, number][] = [
        ['Achieved / Target', formatInr(amount, true) + ' / ' + formatInr(rep.monthlyTargetInr, true), pct],
        ['Visits This Month', String(sites), sites / 6 * 100],
        ['Calls Logged', String(calls), calls / 25 * 100],
        ['Pending Follow-ups', String(pending), pending * 10],
        ['Conversion', conversion + '%', conversion],
      ];
      return <article key={rep.id} className="grid grid-cols-2 items-center gap-4 rounded-lg border border-slate-200 bg-white p-4 lg:grid-cols-6">
        <div><strong>#{i + 1} {rep.name}</strong>
          <p className={good ? 'text-emerald-700' : 'text-amber-700'}>● {good ? 'On Track' : 'Needs Focus'}</p>
        </div>
        {metrics.map(([label, value, width]) => <div key={label}>
          <p className="text-slate-500">{label}</p>
          <p className="my-1 font-mono font-semibold">{value}</p>
          <div className="h-1.5 overflow-hidden rounded bg-slate-100">
            <div className={label === 'Pending Follow-ups' ? 'h-full bg-amber-500' : 'h-full bg-emerald-600'}
              style={{ width: Math.min(100, width) + '%' }} />
          </div>
        </div>)}
      </article>;
    })}
  </section>;
}
