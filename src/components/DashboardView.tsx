import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, CalendarDays, GripVertical, LayoutDashboard, Plus, Save, Settings2, Trash2, Users, X } from 'lucide-react';
import type { ModuleKey } from '../types';
import type { ApiContext, BootstrapPayload } from '../lib/api';
import { api } from '../lib/api';
import { formatInr } from '../lib/crmLogic';
import { ExecutiveOverview } from './ExecutiveOverview';

type WidgetId = 'kpis' | 'pipeline' | 'revenue' | 'followups' | 'recent-leads' | 'leaderboard' | 'agenda' | 'executive';
type WidgetLayout = { id: WidgetId; w: number; h: number };
type DashboardLayout = { version: 1; widgets: WidgetLayout[] };

interface Props {
  data: BootstrapPayload;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
  ctx: ApiContext;
}

const LABELS: Record<WidgetId, string> = {
  kpis: 'Business snapshot', pipeline: 'Sales pipeline', revenue: 'Revenue trend',
  followups: 'Pending follow-ups', 'recent-leads': 'Recent leads',
  leaderboard: 'Team leaderboard', agenda: 'Upcoming agenda', executive: 'Executive overview',
};

const DEFAULTS: Record<string, DashboardLayout> = {
  executive: { version: 1, widgets: [
    { id: 'kpis', w: 12, h: 1 }, { id: 'pipeline', w: 6, h: 2 },
    { id: 'revenue', w: 6, h: 2 }, { id: 'followups', w: 6, h: 2 },
    { id: 'recent-leads', w: 6, h: 2 }, { id: 'leaderboard', w: 6, h: 2 },
    { id: 'agenda', w: 6, h: 2 }, { id: 'executive', w: 12, h: 1 },
  ] },
  sales: { version: 1, widgets: [
    { id: 'kpis', w: 12, h: 1 }, { id: 'pipeline', w: 6, h: 2 },
    { id: 'followups', w: 6, h: 2 }, { id: 'recent-leads', w: 6, h: 2 },
    { id: 'revenue', w: 6, h: 2 }, { id: 'agenda', w: 6, h: 2 },
  ] },
};

const todayKey = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

export const DashboardView: React.FC<Props> = ({ data, onNavigate, ctx }) => {
  const defaults = ctx.role === 'sales_executive' ? DEFAULTS.sales : DEFAULTS.executive;
  const [layout, setLayout] = useState<DashboardLayout>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [dragId, setDragId] = useState<WidgetId | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');

  useEffect(() => {
    setLoaded(false);
    setLayout(defaults);
    let alive = true;
    api.getDashboardLayout(ctx).then(({ layout: saved }) => {
      if (!alive) return;
      if (saved?.version === 1 && Array.isArray(saved.widgets)) {
        const valid = saved.widgets.filter((w: any) => LABELS[w.id as WidgetId] && Number.isInteger(w.w) && w.w >= 3 && w.w <= 12);
        setLayout({ version: 1, widgets: valid.map((w: any) => ({ id: w.id, w: Math.min(12, Math.max(3, w.w)), h: Math.min(3, Math.max(1, Number(w.h) || 1)) })) });
      }
    }).catch(() => setSaveState('error')).finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [ctx.actorId, ctx.role]);

  useEffect(() => {
    if (!loaded) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      api.saveDashboardLayout(layout, ctx).then(() => setSaveState('saved')).catch(() => setSaveState('error'));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [layout, loaded, ctx.actorId, ctx.role]);

  const followUps = useMemo(() => [...data.followUps]
    .filter(f => f.status !== 'Completed')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 6), [data.followUps]);
  const recentLeads = useMemo(() => [...data.leads]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6), [data.leads]);
  const pipeline = useMemo(() => ['New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation', 'Converted'].map(stage => ({
    stage, count: data.leads.filter(l => l.status === stage).length,
  })), [data.leads]);
  const revenue = useMemo(() => {
    const months = Array.from(new Set(data.orders.map(o => o.monthKey))).sort().slice(-6);
    return months.map(month => ({ month, total: data.orders.filter(o => o.monthKey === month).reduce((sum, o) => sum + o.totalValueInr, 0) }));
  }, [data.orders]);
  const maxRevenue = Math.max(1, ...revenue.map(r => r.total));
  const agenda = useMemo(() => [...data.followUps].filter(f => f.status !== 'Completed' && f.dueDate >= todayKey())
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 7), [data.followUps]);
  const leaderboard = useMemo(() => [...data.agentPerformance].sort((a, b) => b.revenueInr - a.revenueInr).slice(0, 5), [data.agentPerformance]);

  const updateWidget = (id: WidgetId, patch: Partial<WidgetLayout>) =>
    setLayout(current => ({ ...current, widgets: current.widgets.map(w => w.id === id ? { ...w, ...patch } : w) }));
  const addWidget = (id: WidgetId) => {
    if (layout.widgets.some(w => w.id === id)) return;
    setLayout(current => ({ ...current, widgets: [...current.widgets, { id, w: id === 'kpis' || id === 'executive' ? 12 : 6, h: 2 }] }));
    setGalleryOpen(false);
  };
  const moveWidget = (target: WidgetId) => {
    if (!dragId || dragId === target) return;
    setLayout(current => {
      const widgets = [...current.widgets];
      const from = widgets.findIndex(w => w.id === dragId);
      const to = widgets.findIndex(w => w.id === target);
      if (from < 0 || to < 0) return current;
      const [moved] = widgets.splice(from, 1);
      widgets.splice(to, 0, moved);
      return { ...current, widgets };
    });
    setDragId(null);
  };

  const renderWidget = (id: WidgetId) => {
    if (id === 'kpis') return <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      {[
        { label: 'Total leads', value: data.metrics.totalLeads.toLocaleString('en-IN'), note: 'All recorded enquiries', mod: 'leads' as ModuleKey },
        { label: 'Active opportunities', value: data.leads.filter(l => !['Converted', 'Lost'].includes(l.status)).length.toLocaleString('en-IN'), note: 'Open sales pipeline', mod: 'leads' as ModuleKey },
        { label: 'Monthly sales', value: formatInr(data.metrics.monthlySalesInr, true), note: 'Confirmed orders', mod: 'orders' as ModuleKey },
        { label: 'Pending follow-ups', value: followUps.length.toLocaleString('en-IN'), note: 'Needs team attention', mod: 'leads' as ModuleKey },
      ].map(k => <button key={k.label} onClick={() => onNavigate(k.mod)} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left hover:border-slate-300 hover:bg-white">
        <div className="text-xs font-medium text-slate-500">{k.label}</div><div className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{k.value}</div><div className="mt-1 text-[11px] text-slate-500">{k.note}</div>
      </button>)}
    </div>;

    if (id === 'pipeline') return <div className="space-y-3">{pipeline.map(p => {
      const pct = data.leads.length ? p.count / data.leads.length * 100 : 0;
      return <button key={p.stage} onClick={() => onNavigate('leads')} className="w-full text-left">
        <div className="mb-1 flex justify-between text-xs"><span className="text-slate-600">{p.stage}</span><span className="font-semibold tabular-nums text-slate-800">{p.count}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#C8102E]" style={{ width: pct + '%' }} /></div>
      </button>;
    })}</div>;

    if (id === 'revenue') return <div className="space-y-3">{revenue.length ? revenue.map(r => <div key={r.month}>
      <div className="mb-1 flex justify-between text-xs"><span className="text-slate-600">{r.month}</span><span className="font-medium text-slate-800">{formatInr(r.total, true)}</span></div>
      <div className="h-2.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-800" style={{ width: (r.total / maxRevenue * 100) + '%' }} /></div>
    </div>) : <p className="text-sm text-slate-500">No order revenue recorded yet.</p>}</div>;

    if (id === 'followups') return <div className="divide-y divide-slate-100">{followUps.length ? followUps.map(f => <button key={f.id} onClick={() => onNavigate('leads', f.leadId)} className="flex w-full items-start justify-between gap-3 py-3 text-left first:pt-0 hover:bg-slate-50">
      <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{f.title}</span><span className="mt-1 block text-xs text-slate-500">{f.channel} · {f.status}</span></span>
      <span className={'shrink-0 text-xs font-semibold ' + (f.dueDate < todayKey() ? 'text-red-600' : 'text-slate-500')}>{f.dueDate}</span>
    </button>) : <p className="py-4 text-sm text-slate-500">You're all caught up.</p>}</div>;

    if (id === 'recent-leads') return <div className="divide-y divide-slate-100">{recentLeads.length ? recentLeads.map(l => <button key={l.id} onClick={() => onNavigate('leads', l.id)} className="flex w-full items-center justify-between gap-3 py-3 text-left first:pt-0 hover:bg-slate-50">
      <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{l.companyName}</span><span className="block truncate text-xs text-slate-500">{l.contactName} · {l.city}</span></span><span className="shrink-0 text-xs text-slate-500">{l.status}</span>
    </button>) : <p className="py-4 text-sm text-slate-500">No leads yet.</p>}</div>;

    if (id === 'leaderboard') return <div className="divide-y divide-slate-100">{leaderboard.map((a, i) => <div key={a.agentId} className="flex items-center justify-between py-3 first:pt-0">
      <span className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span><span><span className="block text-sm font-medium text-slate-800">{a.name}</span><span className="block text-xs text-slate-500">{a.convertedLeads} converted deals</span></span></span><span className="text-sm font-semibold text-slate-800">{formatInr(a.revenueInr, true)}</span>
    </div>)}</div>;

    if (id === 'agenda') return <div className="divide-y divide-slate-100">{agenda.length ? agenda.map(f => <div key={f.id} className="flex items-center gap-3 py-3 first:pt-0"><CalendarDays className="h-4 w-4 text-slate-400" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{f.title}</span><span className="block text-xs text-slate-500">{f.dueDate} · {f.channel}</span></span><span className="text-xs text-slate-500">{f.status}</span></div>) : <p className="py-4 text-sm text-slate-500">No upcoming agenda items.</p>}</div>;

    return <details className="group"><summary className="cursor-pointer list-none text-sm font-medium text-[#C8102E]">Open the complete legacy executive dashboard <ArrowUpRight className="ml-1 inline h-4 w-4" /></summary><div className="mt-4"><ExecutiveOverview data={data} onNavigate={onNavigate} /></div></details>;
  };

  return <div className="dashboard-root space-y-5 min-w-0 w-full max-w-full">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><LayoutDashboard className="h-5 w-5 text-[#C8102E]" /><h1 className="text-2xl font-semibold tracking-tight text-slate-950">My Dashboard</h1></div><p className="mt-1 text-sm text-slate-500">Arrange your workspace around the work that matters.</p></div>
      <div className="flex items-center gap-2">
        <span className="hidden text-xs text-slate-500 sm:inline">{saveState === 'saving' ? 'Saving layout…' : saveState === 'error' ? 'Could not save layout' : 'Layout saved'}</span>
        <button onClick={() => setGalleryOpen(v => !v)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Plus className="h-4 w-4" /> Add widget</button>
        <button onClick={() => setEditMode(v => !v)} className={'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold ' + (editMode ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}><Settings2 className="h-4 w-4" /> {editMode ? 'Done editing' : 'Edit layout'}</button>
      </div>
    </div>

    {galleryOpen && <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Widget gallery</h2><button onClick={() => setGalleryOpen(false)} aria-label="Close widget gallery"><X className="h-4 w-4" /></button></div><div className="flex flex-wrap gap-2">{(Object.keys(LABELS) as WidgetId[]).filter(id => !layout.widgets.some(w => w.id === id)).map(id => <button key={id} onClick={() => addWidget(id)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-400"><Plus className="mr-1 inline h-3.5 w-3.5" />{LABELS[id]}</button>)}</div>{!Object.keys(LABELS).some(id => !layout.widgets.some(w => w.id === id)) && <p className="text-xs text-slate-500">All available widgets are on your dashboard.</p>}</div>}

    {editMode && <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600"><GripVertical className="mr-1 inline h-4 w-4" /> Drag widgets to reorder. Use the size controls to change their width and height. Mobile layout automatically stacks into one column.</div>}

    <div className="custom-dashboard-grid grid grid-cols-12 gap-4" style={{ gridAutoRows: 'minmax(110px, auto)' }}>
      {layout.widgets.map(widget => <section key={widget.id} draggable={editMode && typeof window !== 'undefined' && window.innerWidth >= 768}
        onDragStart={() => setDragId(widget.id)} onDragOver={e => { if (editMode) e.preventDefault(); }} onDrop={() => moveWidget(widget.id)}
        onDragEnd={() => setDragId(null)}
        className={'custom-dashboard-widget relative min-w-0 overflow-hidden rounded-xl border bg-white p-4 shadow-sm transition-all ' + (editMode ? 'border-dashed border-slate-400 cursor-move' : 'border-slate-200') + (dragId === widget.id ? ' opacity-50' : '')}
        style={{ gridColumn: 'span ' + widget.w, gridRow: 'span ' + widget.h }}>
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900">{editMode && <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />}{LABELS[widget.id]}</h2>
          {editMode && <div className="flex shrink-0 items-center gap-1"><button title="Make narrower" onClick={() => updateWidget(widget.id, { w: Math.max(3, widget.w - 2) })} className="rounded border px-2 py-1 text-xs">−</button><button title="Make wider" onClick={() => updateWidget(widget.id, { w: Math.min(12, widget.w + 2) })} className="rounded border px-2 py-1 text-xs">+</button><button title="Reduce height" onClick={() => updateWidget(widget.id, { h: Math.max(1, widget.h - 1) })} className="rounded border px-2 py-1 text-xs">↕−</button><button title="Increase height" onClick={() => updateWidget(widget.id, { h: Math.min(3, widget.h + 1) })} className="rounded border px-2 py-1 text-xs">↕+</button><button title="Remove widget" onClick={() => setLayout(c => ({ ...c, widgets: c.widgets.filter(w => w.id !== widget.id) }))} className="rounded border border-red-200 px-2 py-1 text-xs text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></div>}
        </div>
        {renderWidget(widget.id)}
      </section>)}
    </div>
    <div className="text-[11px] text-slate-400"><Activity className="mr-1 inline h-3.5 w-3.5" /> Dashboard data reflects the currently selected CRM role and business division.</div>
  </div>;
};