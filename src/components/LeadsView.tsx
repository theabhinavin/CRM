import React, { useMemo, useState } from 'react';
import { Plus, Search, X, PhoneCall, UserCheck, Calendar, AlertTriangle, ShieldAlert, Check, Trash2 } from 'lucide-react';
import type { DivisionFilter, DivisionKey, JunkLeadEntry, Lead, LeadSource, LeadTemp, ModuleKey } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatInr, getLeadDivision, screenIndiaMartEnquiry } from '../lib/crmLogic';

interface LeadsViewProps {
  data: BootstrapPayload;
  allData?: BootstrapPayload;
  activeDivision?: DivisionFilter;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
  onStartQuote: (lead: Lead) => void;
}

const STAGES: Lead['status'][] = ['New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation', 'Converted', 'Lost'];
const SOURCES: LeadSource[] = ['Website', 'WhatsApp', 'Phone', 'Email', 'IndiaMART', 'Dealer Referral', 'Exhibition', 'Manual'];

export const LeadsView: React.FC<LeadsViewProps> = ({ data, allData, activeDivision = 'All Divisions', ctx, onRefresh, onNavigate, onStartQuote }) => {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'quarantine'>('pipeline');
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [scoreFilter, setScoreFilter] = useState('All');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('Mumbai');
  const actorBranch = data.employees.find(e => e.id === ctx.actorId)?.branchId ?? 'b-mum';
  const [branchId, setBranchId] = useState(actorBranch);
  function account(name: string, branch = actorBranch) {
    const normalized = name.toLowerCase().replace(/[. ]/g, '');
    const owners: [RegExp, string][] = [
      [/^(l&t|larsen)/, 'emp-amit'], [/^tata/, 'emp-priya'],
      [/^kalpataru/, 'emp-rohan'], [/^jkumar/, 'emp-amit'],
    ];
    const ownerId = owners.find(([pattern]) => pattern.test(normalized))?.[1];
    const owner = data.employees.find(e => e.id === ownerId);
    if (!owner) return null;
    const city = data.branches.find(b => b.id === owner.branchId)?.city;
    const blocked = branch !== owner.branchId ||
      (ctx.role === 'sales_executive' && actorBranch !== owner.branchId);
    return { blocked, banner: <div className="my-1 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">
      🔒 HQ Account Locked · {owner.name} · {city}
      {blocked && <p>Please coordinate with the account owner before contacting this client.</p>}
    </div> };
  }
  const [source, setSource] = useState<LeadSource>('Website');
  const [temperature, setTemperature] = useState<LeadTemp>('Hot');
  const initialProduct = data.products.find(p => p.id === 'p-spm100v') ?? data.products[0];
  const [productId, setProductId] = useState(initialProduct?.id ?? '');
  const [estimatedValueInr, setEstimatedValueInr] = useState(String(initialProduct?.basePriceInr ?? 0));
  const [requirementSummary, setRequirementSummary] = useState('');
  const [division, setDivision] = useState<DivisionKey>(
    activeDivision === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery'
  );
  const [buildingFloors, setBuildingFloors] = useState('');
  const [fireShaftSize, setFireShaftSize] = useState('');
  const [nbcOccupancy, setNbcOccupancy] = useState('Commercial / IT Tower');
  const [mastHeightM, setMastHeightM] = useState('');
  const [rebarDiaMm, setRebarDiaMm] = useState('');
  const [formError, setFormError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [channel, setChannel] = useState<JunkLeadEntry['source']>('IndiaMART');
  const [screening, setScreening] = useState(false);
  const [held, setHeld] = useState<JunkLeadEntry[]>(() =>
    JSON.parse(sessionStorage.getItem('spartan.held.' + ctx.actorId) || '[]'));
  function saveQueue(queue: JunkLeadEntry[]) {
    sessionStorage.setItem('spartan.held.' + ctx.actorId, JSON.stringify(queue));
    setHeld(queue);
  }
  const [showScreener, setShowScreener] = useState(false);
  const [imCompany, setImCompany] = useState('');
  const [imContact, setImContact] = useState('');
  const [imPhone, setImPhone] = useState('');
  const [imCity, setImCity] = useState('Mumbai');
  const [imMsg, setImMsg] = useState('');
  const [imResult, setImResult] = useState<{ isJunk: boolean; message: string } | null>(null);

  // Follow-up state inside detail drawer
  const [fuTitle, setFuTitle] = useState('');
  const [fuDate, setFuDate] = useState('2026-12-23');
  const [fuChannel, setFuChannel] = useState<'Phone' | 'WhatsApp' | 'Site Visit' | 'Email'>('Phone');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.leads.filter((l) => {
      if (stageFilter !== 'All' && l.status !== stageFilter) return false;
      if (scoreFilter !== 'All' && l.aiScore !== scoreFilter) return false;
      if (!q) return true;
      return (
        l.companyName.toLowerCase().includes(q) ||
        l.contactName.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        l.city.toLowerCase().includes(q) ||
        l.requirementSummary.toLowerCase().includes(q)
      );
    });
  }, [data.leads, query, stageFilter, scoreFilter]);

  const activeLead = selectedLead ? data.leads.find((l) => l.id === selectedLead.id) ?? null : null;

  async function submitLead(allowDuplicate = false) {
    if (account(companyName, branchId)?.blocked) return;
    setFormError('');
    if (!companyName.trim() || !contactName.trim() || !phone.trim()) {
      setFormError('Company name, contact person, and phone number are required.');
      return;
    }
    setSaving(true);
    try {
      await api.createLead(
        {
          companyName,
          contactName,
          phone,
          email,
          city,
          branchId,
          source,
          temperature,
          priority: temperature === 'Hot' ? 'High' : 'Normal',
          productIds: productId ? [productId] : [],
          estimatedValueInr: Number(estimatedValueInr) || 0,
          requirementSummary,
          division,
          divisionDetails:
            division === 'Fire Evacuation Lifts'
              ? { buildingFloors: Number(buildingFloors) || undefined, fireShaftSize, nbcOccupancy }
              : { mastHeightM: Number(mastHeightM) || undefined, rebarDiaMm },
          allowDuplicate,
        },
        ctx
      );
      setShowCreate(false);
      setCompanyName('');
      setContactName('');
      setPhone('');
      setEmail('');
      setRequirementSummary('');
      setDuplicateWarning(null);
      await onRefresh();
    } catch (err: any) {
      if (err.status === 409) {
        setDuplicateWarning(err.message);
      } else {
        setFormError(err.message || 'Failed to save lead.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(leadId: string, status: Lead['status']) {
    await api.updateLead(leadId, { status }, ctx);
    await onRefresh();
  }

  async function handleAgentChange(leadId: string, assignedAgentId: string) {
    await api.updateLead(leadId, { assignedAgentId }, ctx);
    await onRefresh();
  }

  async function handleConvert(lead: Lead) {
    const res = await api.convertLead(lead.id, {}, ctx);
    await onRefresh();
    setSelectedLead(null);
    onNavigate('customers', res.customer.id);
  }

  async function handleAddFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLead || !fuTitle.trim()) return;
    await api.createFollowUp(
      {
        leadId: activeLead.id,
        assignedAgentId: activeLead.assignedAgentId,
        title: fuTitle.trim(),
        dueDate: fuDate,
        channel: fuChannel,
      },
      ctx
    );
    setFuTitle('');
    await onRefresh();
  }

  const salesAgents = data.employees.filter((e) =>
    ['sales_executive', 'sales_manager', 'branch_manager'].includes(e.role)
  );

  const quarantinedList = [...held, ...((allData ?? data).quarantinedLeads ?? [])].filter((q) => q.status === 'Quarantined' && (activeDivision === 'All Divisions' || q.divisionGuess === activeDivision));

  async function handleScreenSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (account(imCompany)?.blocked || !imCompany.trim() || !imMsg.trim()) return;
    if (screening) return;
    setScreening(true);
    try {
      if (channel !== 'IndiaMART') {
        const input = {companyName: imCompany.trim(), contactName: imContact.trim(), phone: imPhone.trim(), city: imCity.trim(), message: imMsg.trim()};
        const result = screenIndiaMartEnquiry(input);
        if (result.isJunk) {
          saveQueue([{...input, ...result, id:'sample-local-'+Date.now(), source:channel,
            status:'Quarantined', receivedAt:new Date().toISOString()}, ...held]);
          setActiveTab('quarantine');
        } else {
          await api.createLead({...input, source:channel, branchId:actorBranch, division:result.divisionGuess,
            requirementSummary:input.message, temperature:'Warm', priority:'Normal'},ctx);
          setActiveTab('pipeline');
          await onRefresh();
        }
        setImResult({isJunk:result.isJunk,message:channel+' · '+result.divisionGuess+' · '+(result.isJunk ? 'Held for review: '+result.flagReason : 'Added to pipeline')});
        setImCompany(''); setImContact(''); setImPhone(''); setImMsg('');
        return;
      }
      const res = await api.screenIndiaMartLead(
        { companyName: imCompany, contactName: imContact, phone: imPhone, city: imCity, message: imMsg },
        ctx
      );
      setImResult({
        isJunk: res.isJunk,
        message: res.isJunk
          ? `Quarantined (${res.screening.confidenceScore}% junk confidence): ${res.screening.flagReason}`
          : `Approved into ${res.screening.divisionGuess} pipeline (${res.screening.confidenceScore}% match)!`,
      });
      setImCompany('');
      setImContact('');
      setImPhone('');
      setImMsg('');
      await onRefresh();
      } catch (e) {
      setImResult({isJunk:true,message:e instanceof Error ? e.message : 'Please check the lead details.'});
    } finally { setScreening(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Lead Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.leads.length} enquiries · {quarantinedList.length} held for review · {activeDivision}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImResult(null);
              setShowScreener(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ShieldAlert className="h-4 w-4 text-[#C8102E]" />
            Screen lead
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setDuplicateWarning(null);
              setShowCreate(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Lead
          </button>
        </div>
      </div>

      {/* Tabs: Pipeline vs AI IndiaMART Quarantine */}
      <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('pipeline')}
          className={`px-3.5 py-1.5 rounded font-medium ${activeTab === 'pipeline' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Active Pipeline ({data.leads.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('quarantine')}
          className={`px-3.5 py-1.5 rounded font-medium ${activeTab === 'quarantine' ? 'bg-[#C8102E] text-white' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Online Lead Review ({quarantinedList.length})
        </button>
      </div>

      {activeTab === 'quarantine' ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Flagged enquiries · IndiaMART, WhatsApp & Website (demo)</h2>
              <p className="text-[11px] text-slate-500">Irrelevant home-lift repairs, job seekers, scrap buyers, and incomplete enquiries are stopped before polluting the sales pipeline.</p>
            </div>
          </div>
          {quarantinedList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No blocked enquiries in quarantine. Use "Screen lead" to test incoming leads.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {quarantinedList.map((entry) => (
                <div key={entry.id} className="p-4 flex flex-wrap items-start justify-between gap-4 text-xs">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-blue-50 px-2 py-1 text-blue-800">{entry.source}</span>
                      <span className="font-semibold text-slate-900">{entry.companyName}</span>
                      <span className="text-slate-500">· {entry.contactName} ({entry.phone}) · {entry.city}</span>
                    </div>
                    <p className="text-slate-700 italic">&ldquo;{entry.message}&rdquo;</p>
                    <div className="text-[11px] text-[#C8102E] font-medium">
                      {account(entry.companyName)?.banner}
                      {entry.confidenceScore >= 80 ? 'Likely Junk' : 'Needs Review'} · {entry.flagReason}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={account(entry.companyName)?.blocked}
                      onClick={async () => {
                        try {
                        if (entry.id.startsWith('sample-')) {
                          await api.createLead({
                            companyName: entry.companyName, contactName: entry.contactName,
                            phone: entry.phone, city: entry.city, branchId: actorBranch,
                            source: entry.source, division: entry.divisionGuess, productIds: [],
                            requirementSummary: entry.message, temperature: 'Warm', priority: 'Normal',
                          }, ctx);
                          if (entry.id.startsWith('sample-local-')) saveQueue(held.filter(q=>q.id!==entry.id));
                        } else await api.promoteQuarantinedLead(entry.id, ctx);
                        await onRefresh();
                        } catch (e) { window.alert(e instanceof Error ? e.message : 'Could not promote lead'); }
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-emerald-700 bg-white px-3 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Move to Pipeline
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (entry.id.startsWith('sample-local-')) saveQueue(held.filter(q=>q.id!==entry.id));
                        else if (entry.id.startsWith('sample-')) localStorage.setItem('spartan.' + entry.id, 'dismissed');
                        else await api.discardQuarantinedLead(entry.id, ctx);
                        await onRefresh();
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-slate-300 bg-white px-3 text-[11px] font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Dismiss as Junk
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search company, contact, phone, city..."
            aria-label="Search leads"
            className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#C8102E] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter leads by stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="All">All Stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Filter leads by AI intent"
          value={scoreFilter}
          onChange={(e) => setScoreFilter(e.target.value)}
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
        >
          <option value="All">All AI Intent Scores</option>
          {['High Intent', 'Medium Intent', 'Low Intent', 'Dormant', 'Converted'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Lead Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Company & Contact</th>
                <th className="py-3 px-3">Source / Branch</th>
                <th className="py-3 px-3">Stage</th>
                <th className="py-3 px-3">AI Intent</th>
                <th className="py-3 px-3">Assigned Agent</th>
                <th className="py-3 px-3 text-right">Est. Value</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    No leads match your filters. Try adjusting search terms or create a new lead.
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => {
                  const branch = data.branches.find((b) => b.id === lead.branchId);
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedLead(lead)}
                          className="text-left group"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors">
                            {lead.companyName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {account(lead.companyName)?.banner}
                            {lead.contactName} · <span className="font-mono tabular-nums">{lead.phone}</span>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        <div>{lead.source}</div>
                        <div className="text-[11px] text-slate-400">
                          {branch?.city ?? lead.city} · {getLeadDivision(lead, (allData ?? data).products) === 'Fire Evacuation Lifts' ? 'Fire Lift Div.' : 'Construction Div.'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Stage for ${lead.companyName}`}
                          value={lead.status}
                          onChange={(e) => handleStatusChange(lead.id, e.target.value as Lead['status'])}
                          className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <div
                          className={`font-medium ${
                            lead.aiScore === 'High Intent'
                              ? 'text-emerald-700'
                              : lead.aiScore === 'Medium Intent'
                              ? 'text-amber-700'
                              : lead.aiScore === 'Converted'
                              ? 'text-slate-900'
                              : 'text-slate-500'
                          }`}
                        >
                          {lead.aiScore}
                        </div>
                        <div className="text-[11px] text-slate-400">{lead.temperature}</div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Assigned agent for ${lead.companyName}`}
                          value={lead.assignedAgentId}
                          onChange={(e) => handleAgentChange(lead.id, e.target.value)}
                          className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
                        >
                          {salesAgents.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatInr(lead.estimatedValueInr, true)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLead(lead)}
                          className="text-xs font-medium text-slate-700 hover:text-[#C8102E] mr-3"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => account(lead.companyName)?.blocked ? setSelectedLead(lead) : onStartQuote(lead)}
                          className="text-xs font-medium text-[#C8102E] hover:underline"
                        >
                          Quote
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Follow-up Queue */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Scheduled & Overdue Follow-ups</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {data.followUps.filter((f) => f.status !== 'Completed').length} active reminders
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {data.followUps.slice(0, 6).map((fu) => {
            const emp = data.employees.find((e) => e.id === fu.assignedAgentId);
            return (
              <div key={fu.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">
                    {fu.title}
                    {fu.createdByAi && <span className="ml-2 text-[11px] font-medium text-[#C8102E]">· Spartan AI</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {emp?.name ?? 'Agent'} · {fu.channel} · Due <span className="font-mono tabular-nums">{fu.dueDate}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-medium ${
                      fu.status === 'Completed'
                        ? 'text-emerald-700'
                        : fu.status === 'Overdue'
                        ? 'text-[#C8102E]'
                        : 'text-amber-700'
                    }`}
                  >
                    {fu.status}
                  </span>
                  {fu.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateFollowUp(fu.id, { status: 'Completed' }, ctx);
                        await onRefresh();
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </>
      )}

      {/* AI IndiaMART Enquiry Screener Modal */}
      {showScreener && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleScreenSubmit} className="max-h-[90dvh] overflow-y-auto w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Screen online enquiry</h2>
              <button type="button" onClick={() => setShowScreener(false)} aria-label="Close screener" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <label className="block">Source · rule-based demo
                <select className="block border rounded w-full p-2 mt-1" value={channel}
                  onChange={e=>{setChannel(e.target.value as JunkLeadEntry['source']);setImResult(null)}}>
                  <option>IndiaMART</option><option>WhatsApp</option><option>Website</option>
                </select>
              </label>
              {imResult && (
                <div className={`rounded border px-3 py-2 font-medium ${imResult.isJunk ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                  {imResult.message}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  {account(imCompany)?.banner}
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="im-comp">Company / Sender *</label>
                  <input id="im-comp" value={imCompany} onChange={(e) => setImCompany(e.target.value)} placeholder="e.g. K Raheja Corp" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="im-contact">Contact Name</label>
                  <input required={channel!=="IndiaMART"} id="im-contact" value={imContact} onChange={(e) => setImContact(e.target.value)} placeholder="e.g. Ravi Mehta" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="im-phone">Phone</label>
                  <input required={channel!=="IndiaMART"} id="im-phone" value={imPhone} onChange={(e) => setImPhone(e.target.value)} placeholder="+91 98200..." className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="im-city">City</label>
                  <input id="im-city" value={imCity} onChange={(e) => setImCity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="im-msg">Enquiry message *</label>
                <textarea id="im-msg" rows={3} value={imMsg} onChange={(e) => setImMsg(e.target.value)} placeholder="Paste buyer enquiry message (e.g. 'Need home lift repair' or '2x SFL 150 Fire Evacuation Lift BOQ')" className="w-full rounded-md border border-slate-300 p-2.5" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowScreener(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Close</button>
              <button type="submit" disabled={screening} className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Screen enquiry</button>
            </div>
          </form>
        </div>
      )}

      {/* Create Lead Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="new-lead-title">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 id="new-lead-title" className="text-base font-semibold text-slate-900">Create New Enquiry / Lead</h2>
              <button type="button" onClick={() => setShowCreate(false)} aria-label="Close modal" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-medium">
                  {formError}
                </div>
              )}
              {duplicateWarning && (
                <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-900 space-y-2">
                  <div className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>{duplicateWarning}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => submitLead(true)}
                    className="rounded border border-amber-700 px-3 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Create Anyway
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-company">Company Name *</label>
                  <input id="lead-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" placeholder="e.g. Tata Projects Ltd." />
                  {account(companyName, branchId)?.banner}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-contact">Contact Person *</label>
                  <input id="lead-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" placeholder="e.g. Rohit Kulkarni" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-phone">Phone Number *</label>
                  <input id="lead-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" placeholder="+91 98200 12345" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-email">Email</label>
                  <input id="lead-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" placeholder="name@company.in" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-city">City</label>
                  <input id="lead-city" value={city} onChange={(e) => setCity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-branch">Branch</label>
                  <select id="lead-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-2.5 bg-white">
                    {data.branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-source">Lead Source</label>
                  <select id="lead-source" value={source} onChange={(e) => setSource(e.target.value as LeadSource)} className="h-9 w-full rounded-md border border-slate-300 px-2.5 bg-white">
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-temp">Temperature</label>
                  <select id="lead-temp" value={temperature} onChange={(e) => setTemperature(e.target.value as LeadTemp)} className="h-9 w-full rounded-md border border-slate-300 px-2.5 bg-white">
                    <option value="Hot">Hot</option>
                    <option value="Warm">Warm</option>
                    <option value="Cold">Cold</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-prod">Interested Product</label>
                  <select
                    id="lead-prod"
                    value={productId}
                    onChange={(e) => {
                      setProductId(e.target.value);
                      const prod = data.products.find((p) => p.id === e.target.value);
                      if (prod) {
                        setEstimatedValueInr(String(prod.basePriceInr));
                        setDivision(prod.category === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery');
                      }
                    }}
                    className="h-9 w-full rounded-md border border-slate-300 px-2.5 bg-white"
                  >
                    {data.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.model} — {p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-val">Estimated Value (₹)</label>
                  <input id="lead-val" type="number" value={estimatedValueInr} onChange={(e) => setEstimatedValueInr(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
              </div>
              <div className="border-t border-slate-200 pt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Business Division Form</span>
                  <div className="inline-flex rounded border border-slate-300 overflow-hidden text-[11px]">
                    {(['Construction Machinery', 'Fire Evacuation Lifts'] as DivisionKey[]).map((div) => (
                      <button
                        key={div}
                        type="button"
                        disabled={activeDivision !== 'All Divisions' && div !== activeDivision}
                        onClick={() => {
                          setDivision(div);
                          const product = data.products.find(p => (p.category === 'Fire Evacuation Lifts') === (div === 'Fire Evacuation Lifts'));
                          setProductId(product?.id ?? '');
                          setEstimatedValueInr(String(product?.basePriceInr ?? 0));
                        }}
                        className={`px-2.5 py-1 font-medium ${division === div ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
                      >
                        {div === 'Fire Evacuation Lifts' ? 'Fire Lift' : 'Construction'}
                      </button>
                    ))}
                  </div>
                </div>
                {division === 'Fire Evacuation Lifts' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-md border border-slate-200">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Building Floors</label>
                      <input type="number" value={buildingFloors} onChange={(e) => setBuildingFloors(e.target.value)} placeholder="e.g. 38" className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Fire Shaft Size</label>
                      <input value={fireShaftSize} onChange={(e) => setFireShaftSize(e.target.value)} placeholder="2100×2400 mm" className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">NBC Occupancy</label>
                      <input value={nbcOccupancy} onChange={(e) => setNbcOccupancy(e.target.value)} className="h-8 w-full rounded border border-slate-300 bg-white px-2.5" />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-md border border-slate-200">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Required Mast Height (m)</label>
                      <input type="number" value={mastHeightM} onChange={(e) => setMastHeightM(e.target.value)} placeholder="e.g. 120" className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 font-mono" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Max Rebar Dia (mm)</label>
                      <input value={rebarDiaMm} onChange={(e) => setRebarDiaMm(e.target.value)} placeholder="e.g. 42 mm / 55 mm" className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 font-mono" />
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="lead-req">Machinery Requirement Summary</label>
                <textarea id="lead-req" rows={3} value={requirementSummary} onChange={(e) => setRequirementSummary(e.target.value)} className="w-full rounded-md border border-slate-300 p-2.5" placeholder="Height, capacity, site delivery schedule..." />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 bg-slate-50">
              <button type="button" onClick={() => setShowCreate(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" disabled={saving || account(companyName, branchId)?.blocked} onClick={() => submitLead(false)} className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26] disabled:opacity-60">
                {saving ? 'Saving...' : 'Save Lead'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lead Detail Drawer */}
      {activeLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true">
          <div className="h-full w-full max-w-lg bg-white border-l border-slate-200 shadow-2xl flex flex-col">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{activeLead.companyName}</h2>
                {account(activeLead.companyName)?.banner}
                <div className="text-xs text-slate-500 mt-0.5">
                  {activeLead.contactName} · <span className="font-mono">{activeLead.phone}</span> · {activeLead.source}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedLead(null)} aria-label="Close drawer" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div inert={account(activeLead.companyName)?.blocked} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs inert:opacity-60">
              <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-200">
                <div>
                  <span className="text-slate-500">Estimated Value</span>
                  <div className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatInr(activeLead.estimatedValueInr)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">AI Lead Score</span>
                  <div className="text-sm font-semibold text-emerald-700 mt-0.5">
                    {activeLead.aiScore}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900">Requirement & Explainable AI Assessment</h3>
                <p className="text-slate-700 leading-relaxed">{activeLead.requirementSummary}</p>
                <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-slate-600">
                  <span className="font-medium text-slate-800">Scoring Rationale: </span>
                  {activeLead.aiScoreReason}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {activeLead.status !== 'Converted' && (
                  <button
                    type="button"
                    onClick={() => handleConvert(activeLead)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Convert to Customer 360°
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onStartQuote(activeLead);
                    setSelectedLead(null);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-3.5 text-xs font-medium text-white hover:bg-[#A60D26]"
                >
                  Prepare Quotation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('calls', activeLead.id);
                    setSelectedLead(null);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  View Call History
                </button>
              </div>

              <form onSubmit={handleAddFollowUp} className="space-y-2.5 border-t border-slate-200 pt-4">
                <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                  Schedule Follow-up
                </h3>
                <input
                  value={fuTitle}
                  onChange={(e) => setFuTitle(e.target.value)}
                  placeholder="e.g. Confirm hoist delivery date"
                  className="h-9 w-full rounded-md border border-slate-300 px-3"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={fuDate} onChange={(e) => setFuDate(e.target.value)} className="h-9 rounded-md border border-slate-300 px-2.5" />
                  <select value={fuChannel} onChange={(e) => setFuChannel(e.target.value as any)} className="h-9 rounded-md border border-slate-300 px-2.5 bg-white">
                    <option value="Phone">Phone</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Site Visit">Site Visit</option>
                    <option value="Email">Email</option>
                  </select>
                </div>
                <button type="submit" className="h-8 rounded-md border border-slate-300 px-3 font-medium text-slate-700 hover:bg-slate-50">
                  Add Reminder
                </button>
              </form>

              <div className="border-t border-slate-200 pt-4 space-y-2">
                <h3 className="font-semibold text-slate-900">Recent Linked Calls</h3>
                {data.calls.filter((c) => c.leadId === activeLead.id || c.companyName === activeLead.companyName).length === 0 ? (
                  <p className="text-slate-500">No calls logged for this lead yet.</p>
                ) : (
                  data.calls
                    .filter((c) => c.leadId === activeLead.id || c.companyName === activeLead.companyName)
                    .map((c) => (
                      <div key={c.id} className="rounded border border-slate-200 p-3">
                        <div className="flex justify-between font-medium text-slate-900">
                          <span>{c.direction} · {c.language}</span>
                          <span className="font-mono text-slate-500">{c.dateTime.slice(0, 10)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">{c.aiSummary}</p>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
