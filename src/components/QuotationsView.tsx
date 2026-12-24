import { RevisionHistory } from './RevisionHistory';
import React, { useMemo, useState } from 'react';
import { Plus, Printer, X, Check, ArrowRight, Trash2, Calculator, Lock } from 'lucide-react';
import type { DivisionFilter, DivisionKey, Lead, Product, Quotation, QuotationItem } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import {
  calculateQuotationTotals,
  checkCorporateRateLock,
  formatInr,
  getDivisionTerms,
  getQuoteDivision,
} from '../lib/crmLogic';
import { LiftCalculatorModal } from './LiftCalculatorModal';

interface QuotationsViewProps {
  data: BootstrapPayload;
  allProducts?: Product[];
  activeDivision?: DivisionFilter;
  ctx: ApiContext;
  prefillLead?: Lead | null;
  prefillProduct?: Product | null;
  prefillNote?: string;
  onClearPrefill: () => void;
  onRefresh: () => Promise<void>;
}

export const QuotationsView: React.FC<QuotationsViewProps> = ({
  data,
  allProducts,
  activeDivision = 'All Divisions',
  ctx,
  prefillLead,
  prefillProduct,
  prefillNote = '',
  onClearPrefill,
  onRefresh,
}) => {
  const [selectedQuote, setSelectedQuote] = useState<Quotation | null>(null);
  const [showBuilder, setShowBuilder] = useState(Boolean(prefillLead || prefillProduct));
  const [showCalc, setShowCalc] = useState(false);

  const [quoteDivision, setQuoteDivision] = useState<DivisionKey>(
    prefillLead?.division === 'Fire Evacuation Lifts' || prefillProduct?.category === 'Fire Evacuation Lifts' || activeDivision === 'Fire Evacuation Lifts'
      ? 'Fire Evacuation Lifts'
      : 'Construction Machinery'
  );
  const [customerName, setCustomerName] = useState(prefillLead?.companyName ?? '');
  const [customerGstin, setCustomerGstin] = useState('');
  const [freightInr, setFreightInr] = useState('45000');
  const [installationInr, setInstallationInr] = useState(String(prefillProduct?.quoteSetup?.erection ?? 55000));
  const [notes, setNotes] = useState(prefillNote);
  const [items, setItems] = useState<QuotationItem[]>(() => {
    const p = prefillProduct ?? (prefillLead?.productIds[0] ? data.products.find((pr) => pr.id === prefillLead.productIds[0]) : undefined);
    if (!p) return [];
    return [
      {
        productId: p.id,
        model: p.model,
        name: p.name,
        imageUrl: p.imageUrl,
        quantity: p.quoteSetup?.shafts ?? 1,
        unitPriceInr: ctx.role === 'dealer' ? p.dealerPriceInr : p.basePriceInr,
        discountPct: 2,
        specHighlight: `${p.capacity} · ${p.availability}`,
      },
    ];
  });
  const [pickerProductId, setPickerProductId] = useState(data.products[0]?.id ?? '');
  const [formErr, setFormErr] = useState('');

  const rateLockCheck = useMemo(
    () => checkCorporateRateLock(data.corporateContracts ?? [], customerName, items),
    [data.corporateContracts, customerName, items]
  );

  const customerRate = data.customers.find(c => c.companyName.toLowerCase() === customerName.trim().toLowerCase())?.contractRate;
  const lockedRate = (model: string) => rateLockCheck.contract?.lockedRates[model] ?? customerRate;
  const needsApproval = items.some(item => item.discountPct > 5) || rateLockCheck.requiresApproval || (ctx.role === 'sales_executive' &&
    items.some(item => lockedRate(item.model) != null && lockedRate(item.model) !== item.unitPriceInr));

  const totals = useMemo(
    () =>
      calculateQuotationTotals({
        items,
        freightInr: Number(freightInr) || 0,
        installationInr: Number(installationInr) || 0,
        gstPct: 18,
      }),
    [items, freightInr, installationInr]
  );

  const activeQuote = selectedQuote
    ? data.quotations.find((q) => q.id === selectedQuote.id) ?? null
    : null;

  function addItem() {
    const p = data.products.find((pr) => pr.id === pickerProductId);
    if (!p) return;
    if (!items.length) setQuoteDivision(p.category === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery');
    setItems((prev) => [
      ...prev,
      {
        productId: p.id,
        model: p.model,
        name: p.name,
        imageUrl: p.imageUrl,
        quantity: 1,
        unitPriceInr: ctx.role === 'dealer' ? p.dealerPriceInr : p.basePriceInr,
        discountPct: 0,
        specHighlight: `${p.capacity} · HSN ${p.hsnCode}`,
      },
    ]);
  }

  async function saveQuotation(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!customerName.trim() || items.length === 0) {
      setFormErr('Enter a customer name and add at least one machinery line item.');
      return;
    }
    try {
      const res = await api.createQuotation(
        {
          customerName,
          customerGstin,
          leadId: prefillLead?.id,
          items,
          freightInr: Number(freightInr) || 0,
          installationInr: Number(installationInr) || 0,
          gstPct: 18,
          division: quoteDivision,
          terms: getDivisionTerms(quoteDivision),
          notes,
        },
        ctx
      );
      if (needsApproval && res.quotation.status !== 'Pending Approval') {
        await api.updateQuotation(res.quotation.id, { status: 'Pending Approval' }, ctx);
      }
      setShowBuilder(false);
      onClearPrefill();
      setCustomerName('');
      setItems([]);
      await onRefresh();
      setSelectedQuote(res.quotation);
    } catch (err: any) {
      setFormErr(err.message);
    }
  }

  const canApprove = ['super_admin', 'management', 'branch_manager', 'sales_manager'].includes(ctx.role);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Quotations & Proposals</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Branded industrial proposals with machinery photographs, GST 18%, freight, erection, and VP approval workflow (&gt;5% discount).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCalc(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Calculator className="h-4 w-4 text-[#C8102E]" />
            Lift / Hoist Parameter Calculator
          </button>
          <button
            type="button"
            onClick={() => {
              setFormErr('');
              if (!items.length) {
                setInstallationInr('55000');
                setNotes('');
              }
              setShowBuilder(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
          >
            <Plus className="h-4 w-4" />
            Create Quotation
          </button>
        </div>
      </div>

      {/* Quotation Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Quote No. / Rev</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Machinery</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Valid Until</th>
                <th className="py-3 px-3 text-right">Grand Total (Incl. GST)</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.quotations.map((q) => (
                <tr key={q.id} onClick={() => setSelectedQuote(q)} className="hover:bg-slate-50/80 cursor-pointer">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-900">{q.quoteNumber}</div>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px]">{getQuoteDivision(q, allProducts ?? data.products)}</span>
                    <div className="text-[11px] text-slate-500">Rev {q.revision} · {q.createdAt}</div>
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-900">{q.customerName}</td>
                  <td className="py-3 px-3 text-slate-600">
                    {q.items.map((i) => `${i.quantity}× ${i.model}`).join(', ')}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`font-medium ${
                        q.status === 'Accepted' || q.status === 'Approved'
                          ? 'text-emerald-700'
                          : q.status === 'Pending Approval'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {q.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-600">{q.validUntil}</td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatInr(q.grandTotalInr)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedQuote(q);
                      }}
                      className="h-7 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      Preview PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Corporate Rate Lock Agreements */}
      {(data.corporateContracts ?? []).length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-[#C8102E]" />
            <h2 className="text-xs font-semibold text-slate-900">Corporate Rate Lock Contracts (Approval Guardrails)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 text-xs">
            {(data.corporateContracts ?? []).map((cc) => (
              <div key={cc.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{cc.accountName}</span>
                  <span className="font-mono text-[10px] text-slate-500">Max {cc.maxDiscountPct}% disc</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500">{cc.contractCode} · Valid {cc.validUntil}</div>
                <div className="text-[11px] text-slate-600 pt-1">
                  {Object.entries(cc.lockedRates)
                    .slice(0, 3)
                    .map(([m, p]) => `${m}: ${formatInr(p, true)}`)
                    .join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quotation Builder Modal */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveQuotation} className="w-full max-w-3xl rounded-lg border border-slate-200 bg-white shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Build Branded Industrial Quotation</h2>
              <button type="button" onClick={() => setShowBuilder(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {formErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{formErr}</div>}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="font-medium text-slate-700">Quotation Template / Division</span>
                <div className="inline-flex rounded border border-slate-300 overflow-hidden text-[11px]">
                  {(['Construction Machinery', 'Fire Evacuation Lifts'] as DivisionKey[]).map((div) => (
                    <button
                      key={div}
                      type="button"
                      disabled={activeDivision !== 'All Divisions' && activeDivision !== div}
                      onClick={() => setQuoteDivision(div)}
                      className={`px-3 py-1 font-medium ${quoteDivision === div ? 'bg-[#C8102E] text-white' : 'bg-white text-slate-600'}`}
                    >
                      {div}
                    </button>
                  ))}
                </div>
              </div>
              {rateLockCheck.contract && (
                <div
                  className={`rounded-md border px-3.5 py-2.5 text-[11px] space-y-1 ${
                    needsApproval
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Lock className="h-3.5 w-3.5" />
                    Rate Locked · {rateLockCheck.contract.accountName} ({rateLockCheck.contract.contractCode}) — Max {rateLockCheck.contract.maxDiscountPct}% Discount
                  </div>
                  {needsApproval ? (
                    <ul className="list-disc pl-4 space-y-0.5">
                      {rateLockCheck.violations.map((v, i) => <li key={i}>{v}</li>)}
                      <li className="font-medium">Manager approval required.</li>
                    </ul>
                  ) : (
                    <div>Quoted lines comply with the master rate agreement.</div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Customer / Company *</label>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" placeholder="e.g. Kalpataru Urban Spaces" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Customer GSTIN</label>
                  <input value={customerGstin} onChange={(e) => setCustomerGstin(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" placeholder="27AA..." />
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
                <select value={pickerProductId} onChange={(e) => setPickerProductId(e.target.value)} className="h-9 flex-1 rounded-md border border-slate-300 bg-white px-3">
                  {data.products.map((p) => (
                    <option key={p.id} value={p.id}>{p.model} — {p.name} ({formatInr(p.basePriceInr)})</option>
                  ))}
                </select>
                <button type="button" onClick={addItem} className="h-9 rounded-md bg-slate-900 px-4 font-medium text-white hover:bg-slate-800 whitespace-nowrap">
                  Add Line Item
                </button>
              </div>

              {items.length > 0 && (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="grid grid-cols-12 items-center gap-2 p-3">
                      <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.model} className="h-10 w-14 rounded object-contain border border-slate-200 shrink-0" />
                        ) : (
                          <div className="h-10 w-14 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-mono text-slate-500 shrink-0">CAD</div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{item.model}</div>
                          <label>Unit price (₹)
                            <input type="number" min="1" required className="block w-full rounded border p-1 font-mono" value={item.unitPriceInr}
                              onChange={e => setItems(prev => prev.map((it, i) => i === idx ? { ...it, unitPriceInr: Number(e.target.value) } : it))} />
                          </label>
                          {lockedRate(item.model) != null && <button type="button" className="text-left text-xs text-amber-800"
                            onClick={() => setItems(prev => prev.map((it, i) => i === idx ? { ...it, unitPriceInr: lockedRate(it.model)! } : it))}>
                            🔒 Rate Locked · Use {formatInr(lockedRate(item.model)!)}
                            {needsApproval && item.unitPriceInr !== lockedRate(item.model) && ' · Price differs. Manager approval needed.'}
                          </button>}
                          <div className="text-[11px] text-slate-500 truncate">{item.specHighlight}</div>
                        </div>
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-500 block">Qty</label>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it)))}
                          className="h-8 w-full rounded border border-slate-300 px-2 font-mono"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-500 block">Disc %</label>
                        <input
                          type="number"
                          min={0}
                          max={25}
                          value={item.discountPct}
                          onChange={(e) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, discountPct: Number(e.target.value) } : it)))}
                          className="h-8 w-full rounded border border-slate-300 px-2 font-mono"
                        />
                      </div>
                      <div className="col-span-2 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatInr(item.quantity * item.unitPriceInr * (1 - item.discountPct / 100))}
                      </div>
                      <div className="col-span-1 text-right">
                        <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} aria-label={`Remove ${item.model}`} className="text-slate-400 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Freight (₹)</label>
                      <input type="number" value={freightInr} onChange={(e) => setFreightInr(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Installation (₹)</label>
                      <input type="number" value={installationInr} onChange={(e) => setInstallationInr(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Notes / Special Terms</label>
                    <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-md border border-slate-300 p-2.5" />
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{formatInr(totals.subtotalInr)}</span></div>
                  <div className="flex justify-between text-slate-600"><span>Discount</span><span>-{formatInr(totals.discountInr)}</span></div>
                  <div className="flex justify-between text-slate-600"><span>Freight + Erection</span><span>{formatInr((Number(freightInr) || 0) + (Number(installationInr) || 0))}</span></div>
                  <div className="flex justify-between text-slate-600"><span>GST (18%)</span><span>{formatInr(totals.gstInr)}</span></div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span><span>{formatInr(totals.grandTotalInr)}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowBuilder(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-5 text-xs font-semibold text-white hover:bg-[#A60D26]">{needsApproval ? 'Request Manager Approval' : 'Save Quotation'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Branded Print-Ready Quotation Sheet Modal */}
      {activeQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl rounded-lg bg-white border border-slate-200 shadow-2xl flex flex-col max-h-[92vh] print-only-sheet">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3 no-print">
              <div className="text-sm font-semibold text-slate-900">Proposal Preview — {activeQuote.quoteNumber}</div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => window.print()} className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button type="button" onClick={() => setSelectedQuote(null)} aria-label="Close preview" className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-8 overflow-y-auto space-y-6 text-xs">
              <RevisionHistory key={activeQuote.id} quote={activeQuote} author={data.employees.find(e=>e.id===ctx.actorId)?.name ?? ctx.role} canEdit={!!data.roles.find(r=>r.key===ctx.role)?.permissions.find(p=>p.module==="quotations")?.edit}/>
              <div className="flex items-start justify-between border-b-2 border-[#C8102E] pb-4">
                <div>
                  <div className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    <img src="/spartan/logo.png" alt="Spartan India" className="h-14 w-auto" />
                  </div>
                  <div className="text-[11px] font-medium text-[#C8102E] mt-0.5">
                    {getQuoteDivision(activeQuote, allProducts ?? data.products) === 'Fire Evacuation Lifts'
                      ? 'Division: Fire Evacuation Lifts · IS 15259 / NBC 2016 Part 4 Compliant Proposal'
                      : 'Division: Construction Machinery · IS 1273 / CE Certified Equipment Proposal'}
                  </div>
                  <div className="text-slate-500 mt-1">Mumbai, India · 1800 3000 0150</div>
                  <div className="text-slate-500">marketing@spartanindia.com · www.spartanindia.com</div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold text-slate-900">{activeQuote.quoteNumber}</div>
                  <div className="text-slate-500">Revision {activeQuote.revision} · Date {activeQuote.createdAt}</div>
                  <div className="text-slate-500">Valid until {activeQuote.validUntil}</div>
                </div>
              </div>

              <div className="flex justify-between">
                <div>
                  <div className="text-slate-400">Quoted To</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{activeQuote.customerName}</div>
                  {activeQuote.customerGstin && <div className="font-mono text-slate-600">GSTIN: {activeQuote.customerGstin}</div>}
                </div>
                <div className="text-right">
                  <div className="text-slate-400">Workflow Status</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{activeQuote.status}</div>
                  {activeQuote.approvalBy && <div className="text-[11px] text-emerald-700">Approved by {activeQuote.approvalBy}</div>}
                </div>
              </div>

              <table className="w-full text-left border border-slate-200">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Equipment & Specification</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 text-right">Disc %</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeQuote.items.map((it, i) => (
                    <tr key={i}>
                      <td className="py-3 px-3 flex items-center gap-3">
                        {it.imageUrl && (
                          <img src={it.imageUrl} alt={it.model} className="h-12 w-16 rounded object-contain border border-slate-200 shrink-0" />
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{it.model} — {it.name}</div>
                          <div className="text-[11px] text-slate-500">{it.specHighlight}</div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{it.quantity}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{formatInr(it.unitPriceInr)}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">{it.discountPct}%</td>
                      <td className="py-3 px-3 text-right font-mono font-medium tabular-nums">
                        {formatInr(it.quantity * it.unitPriceInr * (1 - it.discountPct / 100))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2 text-slate-600">
                  <div className="font-semibold text-slate-900">Terms & Conditions</div>
                  <p>{getDivisionTerms(getQuoteDivision(activeQuote, allProducts ?? data.products))}</p>
                  <p>{activeQuote.terms !== getDivisionTerms(getQuoteDivision(activeQuote, allProducts ?? data.products)) && activeQuote.terms}</p>
                  {activeQuote.notes && <p className="italic">{activeQuote.notes}</p>}
                </div>
                <div className="font-mono tabular-nums space-y-1.5 bg-slate-50 p-4 rounded border border-slate-200">
                  <div className="flex justify-between"><span>Subtotal</span><span>{formatInr(activeQuote.subtotalInr)}</span></div>
                  <div className="flex justify-between"><span>Discount</span><span>-{formatInr(activeQuote.discountInr)}</span></div>
                  <div className="flex justify-between"><span>Freight</span><span>{formatInr(activeQuote.freightInr)}</span></div>
                  <div className="flex justify-between"><span>Installation</span><span>{formatInr(activeQuote.installationInr)}</span></div>
                  <div className="flex justify-between"><span>GST ({activeQuote.gstPct}%)</span><span>{formatInr(activeQuote.gstInr)}</span></div>
                  <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-semibold text-slate-900">
                    <span>Grand Total</span><span>{formatInr(activeQuote.grandTotalInr)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3 no-print">
              {activeQuote.status === 'Pending Approval' && canApprove && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateQuotation(activeQuote.id, { status: 'Approved' }, ctx);
                    await onRefresh();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve Quote
                </button>
              )}
              {['Draft', 'Approved'].includes(activeQuote.status) && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateQuotation(activeQuote.id, { status: 'Sent' }, ctx);
                    await onRefresh();
                  }}
                  className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Mark as Sent
                </button>
              )}
              {!['Accepted', 'Pending Approval'].includes(activeQuote.status) && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.convertQuoteToOrder(activeQuote.id, {}, ctx);
                    await onRefresh();
                    setSelectedQuote(null);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
                >
                  Convert to Confirmed Order
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <LiftCalculatorModal
        open={showCalc}
        onClose={() => setShowCalc(false)}
        products={data.products}
        defaultDivision={activeDivision === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery'}
        onApplyProduct={(product, note) => {
          setQuoteDivision(product.category === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery');
          setInstallationInr(String(product.quoteSetup?.erection ?? 55000));
          setItems([
            {
              productId: product.id,
              model: product.model,
              name: product.name,
              imageUrl: product.imageUrl,
              quantity: product.quoteSetup?.shafts ?? 1,
              unitPriceInr: ctx.role === 'dealer' ? product.dealerPriceInr : product.basePriceInr,
              discountPct: 0,
              specHighlight: `${product.capacity} · HSN ${product.hsnCode}`,
            },
          ]);
          setNotes(note);
          setShowBuilder(true);
        }}
      />
    </div>
  );
};
