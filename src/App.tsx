import { DemoLogin } from './components/DemoLogin';
import { previewScope, withTransfers, type Transfers } from './lib/workspaceDemo';
import { applyBrand } from './lib/brand';
import { SalesDesk } from './components/SalesDesk';
import { withDemoData } from './lib/demo';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  Package,
  FileSpreadsheet,
  Truck,
  PhoneCall,
  Wrench,
  ShieldCheck,
  Boxes,
  UserCheck,
  BarChart3,
  Mic,
  Globe,
  Lock,
  Bell,
  Menu,
  X,
} from 'lucide-react';
import type { DivisionFilter, Lead, ModuleKey, Product, RoleKey } from './types';
import { api, type ApiContext, type BootstrapPayload } from './lib/api';
import {
  calculateDashboardMetrics,
  canAccessModule,
  getLeadDivision,
  getOrderDivision,
  getProductDivision,
  getQuoteDivision,
} from './lib/crmLogic';
import { DashboardView } from './components/DashboardView';
import { LeadsView } from './components/LeadsView';
import { CustomersView } from './components/CustomersView';
import { ProductsView } from './components/ProductsView';
import { QuotationsView } from './components/QuotationsView';
import { OrdersView } from './components/OrdersView';
import { CallIntelligenceView } from './components/CallIntelligenceView';
import { ServiceView, MachinesView, InventoryView } from './components/OperationsView';
import { TeamDealersView } from './components/TeamDealersView';
import { ReportsView, AdminView } from './components/ReportsAdminView';
import { CustomerPortalView } from './components/CustomerPortalView';
import { SpartanAiView } from './components/SpartanAiView';

const NAV_GROUPS: {
  label: string;
  items: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: 'Sales & Revenue',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'leads', label: 'Leads', icon: Users },
      { key: 'customers', label: 'Customer 360°', icon: Building2 },
      { key: 'products', label: 'Machinery', icon: Package },
      { key: 'quotations', label: 'Quotations', icon: FileSpreadsheet },
      { key: 'orders', label: 'Orders', icon: Truck },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { key: 'calls', label: 'AI Call Intel', icon: PhoneCall },
      { key: 'spartan-ai', label: 'Spartan AI', icon: Mic },
    ],
  },
  {
    label: 'Operations',
    items: [
      { key: 'service', label: 'Service Tickets', icon: Wrench },
      { key: 'machines', label: 'Machines & AMC', icon: ShieldCheck },
      { key: 'inventory', label: 'Spare Parts', icon: Boxes },
      { key: 'team', label: 'Dealers & Team', icon: UserCheck },
    ],
  },
  {
    label: 'Ecosystem',
    items: [
      { key: 'reports', label: 'Reports', icon: BarChart3 },
      { key: 'portal', label: 'Customer Portal', icon: Globe },
      { key: 'admin', label: 'Roles & Audit', icon: Lock },
    ],
  },
];

export default function App() {
  const [payloadData, setData] = useState<BootstrapPayload | null>(null);
  const [login, setLogin] = useState(false);
  const [personId, setPersonId] = useState('');
  const [transfers, setTransfers] = useState<Transfers>({});
  const person = payloadData?.employees.find(e => e.id === personId);
  const data = useMemo(() => payloadData && previewScope(withTransfers(payloadData, transfers), person),
    [payloadData, transfers, person]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [focusEntityId, setFocusEntityId] = useState<string | undefined>(undefined);
  const [roleKey, setRoleKey] = useState<RoleKey>('super_admin');
  const [divisionFilter, setDivisionFilter] = useState<DivisionFilter>('All Divisions');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [quotePrefillLead, setQuotePrefillLead] = useState<Lead | null>(null);
  const [quotePrefillProduct, setQuotePrefillProduct] = useState<Product | null>(null);
  const [quotePrefillNote, setQuotePrefillNote] = useState('');

  const fetchBootstrap = useCallback(async () => {
    try {
      const payload = await api.bootstrap();
      const demo = withDemoData(applyBrand(payload));
      const receipts = JSON.parse(sessionStorage.getItem('spartan.receipts') ?? '[]');
      demo.notifications = [...receipts, ...demo.notifications].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      setData(demo);
      setLoadErr('');
    } catch (err: any) {
      setLoadErr(err.message || 'Failed to load Spartan CRM data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBootstrap();
  }, [fetchBootstrap]);

  const activeEmployee =
    person ?? data?.employees.find((e) => e.role === roleKey) ?? data?.employees[0];
  const ctx: ApiContext = {
    actorId: activeEmployee?.id ?? 'emp-admin',
    role: roleKey,
  };

  function handleNavigate(mod: ModuleKey, entityId?: string) {
    setActiveModule(mod);
    setFocusEntityId(entityId);
    setMobileNavOpen(false);
    setAiDrawerOpen(false);
  }

  const isExecRole = roleKey === 'super_admin' || roleKey === 'management';
  const effectiveDivision: DivisionFilter = !isExecRole && divisionFilter === 'All Divisions'
    ? activeEmployee?.division ?? 'Construction Machinery' : divisionFilter;

  const scopedData = useMemo<BootstrapPayload | null>(() => {
    if (!data) return null;
    if (effectiveDivision === 'All Divisions') return data;
    const products = data.products.filter((p) => getProductDivision(p) === effectiveDivision);
    const leads = data.leads.filter((l) => getLeadDivision(l, data.products) === effectiveDivision);
    const quotations = data.quotations.filter((q) => getQuoteDivision(q, data.products) === effectiveDivision);
    const orders = data.orders.filter((o) => getOrderDivision(o, data.products) === effectiveDivision);
    const machines = data.machines.filter((m) =>
      effectiveDivision === 'Fire Evacuation Lifts'
        ? m.category === 'Fire Evacuation Lifts'
        : m.category !== 'Fire Evacuation Lifts'
    );
    const nextDb = {
      ...data,
      products,
      leads,
      quotations,
      orders,
      machines,
      tallySyncLogs: data.tallySyncLogs?.filter(log => orders.some(o => o.id === log.orderId)),
    };
    return {
      ...nextDb,
      metrics: calculateDashboardMetrics(nextDb),
    };
  }, [data, effectiveDivision]);

  function handleRoleChange(nextRole: RoleKey) {
    setRoleKey(nextRole);
    if (nextRole === 'customer') {
      setActiveModule('portal');
    } else if (activeModule === 'portal' && nextRole !== 'super_admin' && nextRole !== 'management') {
      setActiveModule('dashboard');
    } else if (nextRole === 'service_technician') {
      setActiveModule('service');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div className="text-center space-y-2">
          <div className="font-display text-2xl font-bold tracking-tight text-slate-900">SPARTAN CRM</div>
          <div className="text-xs text-slate-500">Loading enterprise workspace...</div>
        </div>
      </div>
    );
  }

  if (loadErr || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] p-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 text-center space-y-3">
          <div className="font-semibold text-red-700">Unable to load Spartan CRM</div>
          <p className="text-xs text-slate-600">{loadErr}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchBootstrap();
            }}
            className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (login) return <DemoLogin employees={data.employees}
    onCancel={() => { setLogin(false); setPersonId(''); setRoleKey('super_admin'); }}
    onEnter={e => { setPersonId(e.id); setRoleKey(e.role); setLogin(false); }} />;

  const unreadCount = data.notifications.filter((n) => !n.read).length;
  const activeNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeModule)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#111827]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] bg-[#0C1A2E] text-slate-300 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-5 bg-white border-b-[3px] border-[#FFC107] shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate(roleKey === 'customer' ? 'portal' : 'dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <img src="/spartan/logo.png" alt="Spartan India" className="h-14 w-auto" />
            <span className="border-l border-slate-200 pl-3 text-lg font-bold text-[#074e8d]">CRM</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden text-slate-600 hover:text-slate-950"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main CRM navigation">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              canAccessModule(data.roles, roleKey, item.key, 'view')
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeModule === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNavigate(item.key)}
                        className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#074e8d] text-white shadow-[inset_3px_0_0_#FFC107]'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-4 py-3.5 text-[11px] text-slate-400 shrink-0">
          <div className="font-semibold text-white text-sm truncate">{activeEmployee?.name}</div>
          <div className="truncate">{activeEmployee?.designation}</div>
          <button className="text-xs text-sky-200 underline mt-2" onClick={() => {
            handleNavigate('dashboard'); setDivisionFilter('All Divisions'); setNotifOpen(false);
            setQuotePrefillLead(null); setQuotePrefillProduct(null); setQuotePrefillNote('');
            setLogin(true);
          }}>{person ? 'Sign out' : 'Demo login'}</button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar — 3 clean zones */}
        <header className="sticky top-0 z-30 flex-wrap py-2 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 shrink-0 rounded-md border border-slate-200 flex items-center justify-center text-slate-700"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="text-slate-400 hidden sm:inline">Spartan India</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate hidden sm:inline">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {person ? <span className="text-xs text-sky-800 max-w-28 truncate">{person.name}</span> : <select
              aria-label="Active workspace role"
              value={roleKey}
              onChange={(e) => handleRoleChange(e.target.value as RoleKey)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 max-w-[132px] sm:max-w-[160px]"
            >
              {data.roles.map((r) => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>}

            <div className="relative">
              <button
                type="button"
                onClick={async () => {
                  setNotifOpen(!notifOpen);
                  if (!notifOpen && unreadCount > 0) {
                    const receipts = data.notifications.filter(n => n.id.startsWith('receipt-'));
                    sessionStorage.setItem('spartan.receipts', JSON.stringify(receipts.map(n => ({ ...n, read: true }))));
                    await api.markNotificationsRead();
                    await fetchBootstrap();
                  }
                }}
                aria-label="Notifications"
                className="relative h-9 w-9 rounded-md border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-[#C8102E] px-1 text-[10px] font-semibold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-semibold text-slate-900 flex justify-between">
                    <span>Business Alerts</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-700">Close</button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                    {data.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          handleNavigate(n.module);
                          setNotifOpen(false);
                        }}
                        className="w-full text-left p-3.5 hover:bg-slate-50"
                      >
                        <div className={`font-semibold ${n.severity === 'critical' ? 'text-[#C8102E]' : 'text-slate-900'}`}>
                          {n.title}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{n.message}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {canAccessModule(data.roles, roleKey, 'spartan-ai', 'view') && (
              <button
                type="button"
                onClick={() => setAiDrawerOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-2.5 sm:px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Mic className="h-3.5 w-3.5 text-[#F87171]" />
                <span className="sm:hidden">Ask AI</span>
                <span className="hidden sm:inline">Ask Spartan AI</span>
              </button>
            )}
          </div>
          <div role="group" aria-label="Active business division" className="flex max-w-full overflow-x-auto rounded-full bg-slate-100 p-1 mx-auto">
            {(['All Divisions', 'Construction Machinery', 'Fire Evacuation Lifts'] as const)
              .filter(d => isExecRole || d !== 'All Divisions').map(d => (
                <button key={d} aria-pressed={d === effectiveDivision} onClick={() => {
                  if (d === effectiveDivision) return;
                  setQuotePrefillLead(null);
                  setQuotePrefillProduct(null);
                  setQuotePrefillNote('');
                  setDivisionFilter(d);
                }}
                  className="rounded-full px-3 py-2 text-xs font-semibold text-slate-600 aria-pressed:bg-[#C8102E] aria-pressed:text-white">{d}</button>
              ))}
          </div>
        </header>

        {/* Active Module Viewport */}
        <main key={roleKey + personId + effectiveDivision} className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {scopedData && (
            <>
              {activeModule === 'dashboard' && (
                <>
                  {['super_admin', 'management', 'sales_manager', 'branch_manager'].includes(roleKey) &&
                    <SalesDesk data={scopedData} branch={person?.role === 'branch_manager' ? person.branchId : undefined}
                      onTransfer={(ids, from, to) => setTransfers(prev => {
                        const next = {...prev};
                        for (const id of ids) next[id] = {from: prev[id]?.from ?? from, to};
                        return next;
                      })} onUndo={() => setTransfers({})} hasTransfers={!!Object.keys(transfers).length} />}
                  <DashboardView data={scopedData} onNavigate={handleNavigate} ctx={ctx} />
                </>
              )}
              {activeModule === 'leads' && (
                <LeadsView
                  data={scopedData}
                  allData={data}
                  activeDivision={effectiveDivision}
                  ctx={ctx}
                  onRefresh={fetchBootstrap}
                  onNavigate={handleNavigate}
                  onStartQuote={(lead) => {
                    setQuotePrefillLead(lead);
                    setQuotePrefillProduct(null);
                    setQuotePrefillNote('');
                    handleNavigate('quotations');
                  }}
                />
              )}
              {activeModule === 'customers' && (
                <CustomersView
                  data={scopedData}
                  ctx={ctx}
                  initialCustomerId={focusEntityId}
                  onRefresh={fetchBootstrap}
                  onNavigate={handleNavigate}
                />
              )}
              {activeModule === 'products' && (
                <ProductsView
                  data={scopedData}
                  activeDivision={effectiveDivision}
                  ctx={ctx}
                  onRefresh={fetchBootstrap}
                  onQuoteProduct={(product, configNote) => {
                    setQuotePrefillProduct(product);
                    setQuotePrefillLead(null);
                    setQuotePrefillNote(configNote ?? '');
                    handleNavigate('quotations');
                  }}
                />
              )}
              {activeModule === 'quotations' && (
                <QuotationsView
                  data={scopedData}
                  allProducts={data.products}
                  activeDivision={effectiveDivision}
                  ctx={ctx}
                  prefillLead={quotePrefillLead}
                  prefillProduct={quotePrefillProduct}
                  prefillNote={quotePrefillNote}
                  onClearPrefill={() => {
                    setQuotePrefillLead(null);
                    setQuotePrefillProduct(null);
                    setQuotePrefillNote('');
                  }}
                  onRefresh={fetchBootstrap}
                />
              )}
              {activeModule === 'orders' && (
                <OrdersView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'calls' && (
                <CallIntelligenceView
                  data={scopedData}
                  ctx={ctx}
                  initialFocusId={focusEntityId}
                  onRefresh={fetchBootstrap}
                  onNavigate={handleNavigate}
                />
              )}
              {activeModule === 'service' && (
                <ServiceView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'machines' && (
                <MachinesView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'inventory' && (
                <InventoryView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'team' && (
                <TeamDealersView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'reports' && <ReportsView data={scopedData} />}
              {activeModule === 'admin' && (
                <AdminView data={scopedData} ctx={ctx} onRefresh={fetchBootstrap} />
              )}
              {activeModule === 'portal' && (
                <CustomerPortalView
                  data={data}
                  ctx={ctx}
                  customerId={activeEmployee?.linkedCustomerId ?? 'cust-abc'}
                  onRefresh={fetchBootstrap}
                />
              )}
              {activeModule === 'spartan-ai' && (
                <SpartanAiView
                  data={data}
                  ctx={ctx}
                  onNavigate={handleNavigate}
                  onRefresh={fetchBootstrap}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating Slide-Over Spartan AI Drawer */}
      {aiDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="Spartan AI assistant">
          <div className="relative h-full w-full max-w-lg bg-white shadow-2xl flex flex-col">
            <button
              type="button"
              onClick={() => setAiDrawerOpen(false)}
              aria-label="Close Spartan AI drawer"
              className="absolute right-4 top-3 z-10 h-8 w-8 rounded-md bg-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex-1 h-full">
              <SpartanAiView
                data={data}
                ctx={ctx}
                compact
                onNavigate={handleNavigate}
                onRefresh={fetchBootstrap}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}