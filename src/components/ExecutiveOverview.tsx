import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { ArrowUpRight, ArrowDownRight, Download, Filter } from 'lucide-react';
import type { ModuleKey } from '../types';
import type { BootstrapPayload } from '../lib/api';
import { calculateDashboardMetrics, formatInr } from '../lib/crmLogic';

interface DashboardViewProps {
  data: BootstrapPayload;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
}

const MONTH_LABELS: Record<string, string> = {
  '2026-08': 'Aug',
  '2026-09': 'Sep',
  '2026-10': 'Oct',
  '2026-11': 'Nov',
  '2026-12': 'Dec',
};

export const ExecutiveOverview: React.FC<DashboardViewProps> = ({ data, onNavigate }) => {
  const [branchId, setBranchId] = useState('all');
  const [region, setRegion] = useState('all');
  const [monthKey, setMonthKey] = useState('2026-12');
  const [productId, setProductId] = useState('all');

  const metrics = useMemo(
    () => calculateDashboardMetrics(data, { branchId, region, monthKey, productId }),
    [data, branchId, region, monthKey, productId]
  );

  const revenueSeries = useMemo(() => {
    const months = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
    return months.map((m) => {
      const sum = data.orders
        .filter(
          (o) =>
            o.monthKey === m &&
            (branchId === 'all' || o.branchId === branchId) &&
            (region === 'all' || o.region === region) &&
            (productId === 'all' || o.items.some((i) => i.productId === productId))
        )
        .reduce((acc, o) => acc + o.totalValueInr, 0);
      return {
        month: MONTH_LABELS[m] ?? m,
        revenueLakhs: Number((sum / 100000).toFixed(1)),
        raw: sum,
      };
    });
  }, [data.orders, branchId, region, productId]);

  const regionChart = useMemo(() => {
    const regions = ['West', 'South', 'North', 'East'] as const;
    return regions.map((r) => {
      const val = data.orders
        .filter((o) => o.region === r && (productId === 'all' || o.items.some((i) => i.productId === productId)))
        .reduce((acc, o) => acc + o.totalValueInr, 0);
      return { region: r, valueLakhs: Number((val / 100000).toFixed(1)) };
    });
  }, [data.orders, productId]);

  const productMix = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of data.orders) {
      if (branchId !== 'all' && o.branchId !== branchId) continue;
      if (region !== 'all' && o.region !== region) continue;
      for (const item of o.items) {
        map.set(item.model, (map.get(item.model) ?? 0) + item.quantity * item.unitPriceInr);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([model, rev]) => ({ model, revenueLakhs: Number((rev / 100000).toFixed(1)), rev }));
  }, [data.orders, branchId, region]);

  const topAgents = useMemo(() => {
    return [...data.agentPerformance]
      .sort((a, b) => b.revenueInr - a.revenueInr)
      .slice(0, 5);
  }, [data.agentPerformance]);

  const activeDeals = useMemo(() => {
    return data.leads
      .filter((l) => l.status !== 'Converted' && l.status !== 'Lost')
      .filter((l) => (branchId === 'all' || l.branchId === branchId) && (region === 'all' || l.region === region))
      .sort((a, b) => b.estimatedValueInr - a.estimatedValueInr)
      .slice(0, 5);
  }, [data.leads, branchId, region]);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Executive Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live metrics from orders, leads, quotations, AMCs, and service tickets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Filter className="h-4 w-4 text-slate-400 mr-1 hidden sm:block" />
          <select
            aria-label="Filter by month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#C8102E] focus:outline-none"
          >
            <option value="2026-12">Dec 2026</option>
            <option value="2026-11">Nov 2026</option>
            <option value="2026-10">Oct 2026</option>
            <option value="2026-09">Sep 2026</option>
            <option value="2026-08">Aug 2026</option>
          </select>
          <select
            aria-label="Filter by region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#C8102E] focus:outline-none"
          >
            <option value="all">All Regions</option>
            <option value="West">West Region</option>
            <option value="South">South Region</option>
            <option value="North">North Region</option>
            <option value="East">East Region</option>
          </select>
          <select
            aria-label="Filter by branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#C8102E] focus:outline-none"
          >
            <option value="all">All Branches</option>
            {data.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by product"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#C8102E] focus:outline-none max-w-[180px]"
          >
            <option value="all">All Machinery</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.model}
              </option>
            ))}
          </select>
          <a
            href="/api/reports/export?type=sales"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* KPI Band — clean single-elevation grid with hairline dividers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-left p-5 hover:bg-slate-50/70 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Monthly Confirmed Sales</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInr(metrics.monthlySalesInr, true)}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            <span className={`inline-flex items-center font-medium tabular-nums ${metrics.monthOverMonthPct >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {metrics.monthOverMonthPct >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5 mr-0.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5 mr-0.5" />
              )}
              {metrics.monthOverMonthPct >= 0 ? '+' : ''}
              {metrics.monthOverMonthPct}% vs prior mo
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-left p-5 hover:bg-slate-50/70 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Total Revenue (YTD)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInr(metrics.totalRevenueInr, true)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.confirmedOrdersCount} orders · {formatInr(metrics.outstandingPaymentsInr, true)} pending payment
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('leads')}
          className="text-left p-5 hover:bg-slate-50/70 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Pipeline & Lead Conversion</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.conversionRatePct}%
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.totalLeads} leads · {metrics.highIntentLeads} high-intent · {metrics.newEnquiries} new
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('quotations')}
          className="text-left p-5 hover:bg-slate-50/70 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500">Pending Quotations</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInr(metrics.pendingQuotationsValueInr, true)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.pendingQuotationsCount} open quotes · {metrics.qualifiedLeads} qualified leads
          </div>
        </button>
      </div>

      {/* Secondary Operations Strip (quiet, unboxed inline figures) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('service')}
          className="flex flex-col text-left rounded-lg border border-slate-200 bg-white px-4 py-3.5 hover:border-slate-300 transition-colors"
        >
          <span className="text-xs text-slate-500 leading-snug">Open Service Complaints</span>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{metrics.openServiceTickets}</span>
            <span className="text-xs font-medium text-[#C8102E] whitespace-nowrap">{metrics.criticalServiceTickets} critical</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('machines')}
          className="flex flex-col text-left rounded-lg border border-slate-200 bg-white px-4 py-3.5 hover:border-slate-300 transition-colors"
        >
          <span className="text-xs text-slate-500 leading-snug">AMC Renewals Due</span>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{metrics.amcRenewalsDue}</span>
            <span className="text-xs text-amber-700 font-medium whitespace-nowrap">{formatInr(metrics.amcContractValueInr, true)} active</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('machines')}
          className="flex flex-col text-left rounded-lg border border-slate-200 bg-white px-4 py-3.5 hover:border-slate-300 transition-colors"
        >
          <span className="text-xs text-slate-500 leading-snug">Active Installations</span>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{metrics.totalInstallations}</span>
            <span className="text-xs text-slate-500 whitespace-nowrap">Serial tracked</span>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="flex flex-col text-left rounded-lg border border-slate-200 bg-white px-4 py-3.5 hover:border-slate-300 transition-colors"
        >
          <span className="text-xs text-slate-500 leading-snug">Low-Stock Spare SKUs</span>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{metrics.lowStockParts}</span>
            <span className="text-xs text-amber-700 font-medium whitespace-nowrap">Reorder review</span>
          </div>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Confirmed Order Value</h2>
              <p className="text-xs text-slate-500">Aug–Dec 2026 trajectory (₹ Lakhs)</p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              YTD {formatInr(metrics.yearlySalesInr, true)}
            </span>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="spartanRedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C8102E" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#C8102E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="L" />
                <Tooltip
                  formatter={(v: any) => [`₹${v} L`, 'Order Value']}
                  contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenueLakhs"
                  stroke="#C8102E"
                  strokeWidth={2}
                  fill="url(#spartanRedGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Region-Wise Sales</h2>
            <p className="text-xs text-slate-500">Cumulative order value by zone (₹ Lakhs)</p>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regionChart} layout="vertical" margin={{ top: 4, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} unit="L" />
                <YAxis dataKey="region" type="category" width={54} tick={{ fontSize: 12, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v: any) => [`₹${v} L`, 'Revenue']}
                  contentStyle={{ borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="valueLakhs" radius={[0, 4, 4, 0]} barSize={22}>
                  {regionChart.map((entry, idx) => (
                    <Cell key={entry.region} fill={idx === 0 ? '#C8102E' : '#1C2431'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Top Machinery Revenue Mix</h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
            >
              View Catalogue
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {productMix.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">No orders match the selected filters.</div>
            ) : (
              productMix.map((p) => (
                <div key={p.model} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">{p.model}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {data.products.find((pr) => pr.model === p.model)?.name ?? 'Spartan Equipment'}
                    </div>
                  </div>
                  <div className="font-mono text-sm font-medium text-slate-900 tabular-nums ml-4 shrink-0">
                    {formatInr(p.rev, true)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Sales Executive Performance</h2>
            <button
              type="button"
              onClick={() => onNavigate('calls')}
              className="text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
            >
              Agent Analytics
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Executive</th>
                  <th className="py-2.5 px-3 text-right">Calls</th>
                  <th className="py-2.5 px-3 text-right">Conv.</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topAgents.map((a) => (
                  <tr key={a.agentId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{a.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {a.pendingLeads} pending · {a.highIntentPending} high-intent
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{a.connectedCalls}/{a.totalCalls}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{a.convertedLeads}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium tabular-nums text-slate-900">
                      {formatInr(a.revenueInr, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* High-Value Active Opportunities & Dealer Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Priority Active Opportunities</h2>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
            >
              Manage Leads
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Company</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">AI Intent</th>
                  <th className="py-2.5 px-4 text-right">Est. Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeDeals.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{l.companyName}</div>
                      <div className="text-[11px] text-slate-500">
                        {l.contactName} · {l.city} · {l.source}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{l.status}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-medium ${
                          l.aiScore === 'High Intent'
                            ? 'text-emerald-700'
                            : l.aiScore === 'Medium Intent'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {l.aiScore}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatInr(l.estimatedValueInr, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Dealer Network Snapshot</h2>
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
            >
              All Dealers
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.dealers.map((d) => {
              const pct = d.annualTargetInr > 0 ? Math.round((d.achievedSalesInr / d.annualTargetInr) * 100) : 0;
              return (
                <div key={d.id} className="px-5 py-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-900 truncate pr-2">{d.companyName}</span>
                    <span className="font-mono text-slate-700 tabular-nums shrink-0">{pct}%</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {d.territory} · {formatInr(d.achievedSalesInr, true)} / {formatInr(d.annualTargetInr, true)}
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#C8102E] rounded-full"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};