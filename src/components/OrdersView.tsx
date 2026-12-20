import React, { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { Order, OrderStage, PaymentSyncStatus } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { canAccessModule, formatInr, getOrderDivision } from '../lib/crmLogic';

interface OrdersViewProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
}

const STAGES: OrderStage[] = [
  'Order Confirmation',
  'Production',
  'Dispatch',
  'Delivery',
  'Installation',
  'Completed',
];

const milestones = ['Site Survey', 'Material Dispatch', 'Installation (4–5 mo)', 'PWD Approval', 'Handover & AMC'];

function FireLiftProgress({ order, editable }: { order: Order; editable: boolean }) {
  const key = 'spartan.stage.' + order.id;
  const initial = order.stage === 'Completed' ? 4 : order.stage === 'Installation' ? 2 :
    ['Dispatch', 'Delivery'].includes(order.stage) ? 1 : 0;
  const [step, setStep] = useState(() => Number(localStorage.getItem(key) ?? initial));
  const [toast, setToast] = useState('');
  React.useEffect(() => {
    const timer = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  return <div className="p-3">
    <div className="flex gap-1">
      {milestones.map((label, i) => <button key={label} disabled={!editable} aria-current={step === i ? 'step' : undefined}
        className={`flex-1 rounded border-t-4 py-2 text-xs font-semibold ${i === step ? 'border-[#C8102E] bg-red-50' : i < step ? 'border-emerald-500' : 'border-slate-200 text-slate-500'}`}
        onClick={() => {
          localStorage.setItem(key, String(i));
          setStep(i);
          setToast('Stage updated · ' + label);
        }}>{i + 1}. {label}</button>)}
    </div>
    {toast && <div role="status" className="fixed bottom-5 right-5 z-50 rounded bg-slate-900 px-4 py-3 text-white">{toast}</div>}
  </div>;
}

export const OrdersView: React.FC<OrdersViewProps> = ({ data, ctx, onRefresh }) => {
  const [stageFilter, setStageFilter] = useState('All');
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'NEFT/RTGS' | 'Cheque' | 'LC' | 'UPI'>('NEFT/RTGS');
  const [payRef, setPayRef] = useState('');

  // Tally-to-Sales Payment Sync state
  const [showTallyModal, setShowTallyModal] = useState(false);
  const [tallyOrderId, setTallyOrderId] = useState(data.orders[0]?.id ?? '');
  const [tallyVoucher, setTallyVoucher] = useState('');
  const [tallyLedger, setTallyLedger] = useState('');
  const [tallyAmount, setTallyAmount] = useState('');
  const [tallyStatus, setTallyStatus] = useState<PaymentSyncStatus>('Paid');
  const [tallyDueDate, setTallyDueDate] = useState('2026-12-30');
  const [tallyNotes, setTallyNotes] = useState('');
  const [tallyMsg, setTallyMsg] = useState('');
  const [tallyErr, setTallyErr] = useState('');

  const editable = canAccessModule(data.roles, ctx.role, 'orders', 'edit');
  const [syncing, setSyncing] = useState(false);
  async function simulate(order: Order, status: PaymentSyncStatus) {
    const due = Math.max(0, order.totalValueInr - order.paidAmountInr);
    const amount = status === 'Paid' ? due : status === 'Partial' ? Math.floor(due / 2) : 0;
    setSyncing(true);
    try {
      const result = await api.syncTallyPayment({
        orderId: order.id, ledgerName: order.customerName, voucherNumber: 'DEMO-' + Date.now(),
        amountInr: amount, paymentStatus: status, notes: 'Simulated Tally payment',
      }, ctx);
      setTallyMsg(result.notification.message);
      await onRefresh();
    } catch {
      setTallyMsg('Payment update failed. Please retry.');
    } finally {
      setSyncing(false);
    }
  }

  const filtered = data.orders.filter((o) => stageFilter === 'All' || o.stage === stageFilter);
  const tallyLogs = data.tallySyncLogs ?? [];

  async function handleStageUpdate(orderId: string, stage: OrderStage) {
    await api.updateOrder(orderId, { stage }, ctx);
    await onRefresh();
  }

  async function handleLogPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentOrder || !(Number(payAmount) > 0)) return;
    await api.updateOrder(
      paymentOrder.id,
      { paymentAmountInr: Number(payAmount), paymentMode: payMode, paymentRef: payRef },
      ctx
    );
    const receipt = {
      id: 'receipt-' + Date.now(), timestamp: new Date().toISOString(), read: false,
      recipientAgentId: paymentOrder.assignedAgentId, module: 'orders', severity: 'info',
      title: 'Payment received · ' + paymentOrder.customerName,
      message: paymentOrder.orderNumber + ' · Received ' + formatInr(Number(payAmount)) +
        ' · Pending ' + formatInr(Math.max(0, paymentOrder.totalValueInr - paymentOrder.paidAmountInr - Number(payAmount))),
    };
    const receipts = data.notifications.filter(n => n.id.startsWith('receipt-'));
    sessionStorage.setItem('spartan.receipts', JSON.stringify([receipt, ...receipts].slice(0, 20)));
    setPaymentOrder(null);
    setPayAmount('');
    setPayRef('');
    await onRefresh();
  }

  async function handleTallySync(e: React.FormEvent) {
    e.preventDefault();
    setTallyErr('');
    if (!tallyOrderId || !tallyVoucher.trim()) {
      setTallyErr('Select an order and enter a Tally voucher number.');
      return;
    }
    try {
      const res = await api.syncTallyPayment(
        {
          orderId: tallyOrderId,
          voucherNumber: tallyVoucher.trim(),
          ledgerName: tallyLedger.trim(),
          amountInr: Number(tallyAmount) || 0,
          paymentStatus: tallyStatus,
          dueDate: tallyDueDate,
          notes: tallyNotes,
        },
        ctx
      );
      setTallyMsg(res.notification.message);
      setShowTallyModal(false);
      setTallyVoucher('');
      setTallyLedger('');
      setTallyAmount('');
      setTallyNotes('');
      await onRefresh();
    } catch (err: any) {
      setTallyErr(err.message || 'Failed to sync Tally voucher.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sales Orders & Fulfillment</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track lifecycle from PO confirmation through dispatch, installation, and Tally-to-Sales payment alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTallyErr('');
              if (!tallyOrderId && data.orders[0]) setTallyOrderId(data.orders[0].id);
              setShowTallyModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Post Tally Entry
          </button>
          <select
            aria-label="Filter orders by stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="All">All Stages ({data.orders.length})</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
      </div>

      {tallyMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span><strong>Tally Alert Pushed:</strong> {tallyMsg}</span>
          <button type="button" onClick={() => setTallyMsg('')} className="text-emerald-700 hover:underline">Dismiss</button>
        </div>
      )}

      {/* Stage Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STAGES.map((st) => {
          const count = data.orders.filter((o) => o.stage === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(stageFilter === st ? 'All' : st)}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                stageFilter === st
                  ? 'border-[#C8102E] bg-[#C8102E]/5'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] text-slate-500 truncate">{st}</div>
              <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-0.5">{count}</div>
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
              <tr>
                <th className="py-3 px-4">Order / PO No.</th>
                <th className="py-3 px-3">Customer & Site</th>
                <th className="py-3 px-3">Machinery</th>
                <th className="py-3 px-3">Lifecycle Stage</th>
                <th className="py-3 px-3">Tally Sync Status</th>
                <th className="py-3 px-3 text-right">Total Value</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ord) => {
                const pending = Math.max(0, ord.totalValueInr - ord.paidAmountInr);
                const payStatus: PaymentSyncStatus =
                  ord.paymentStatus ?? (pending === 0 ? 'Paid' : 'Pending');
                return (
                  <React.Fragment key={ord.id}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-slate-900">{ord.orderNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">{ord.poNumber} · {ord.orderDate}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{ord.customerName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[190px]">{ord.siteLocation}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      {ord.items.map((i) => `${i.quantity}× ${i.model}`).join(', ')}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Stage for ${ord.orderNumber}`}
                        value={ord.stage}
                        onChange={(e) => handleStageUpdate(ord.id, e.target.value as OrderStage)}
                        className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-800"
                      >
                        {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <div
                        className={`font-medium ${
                          payStatus === 'Paid'
                            ? 'text-emerald-700'
                            : payStatus === 'Overdue'
                            ? 'text-[#C8102E]'
                            : 'text-amber-700'
                        }`}
                      >
                        {payStatus === 'Overdue' ? 'Overdue' : payStatus === 'Pending' ? 'Pending in Tally' : 'Synced · ' + payStatus}
                      </div>
                      {editable && pending > 0 && <details className="my-1 text-[11px]">
                        <summary className="cursor-pointer text-slate-600">Simulate Tally Payment Update (Demo)</summary>
                        <div className="flex gap-1 py-1">
                          {(['Paid', 'Partial', 'Overdue'] as const).map(status =>
                            <button key={status} disabled={syncing || (status === 'Partial' && pending < 2)}
                              onClick={() => simulate(ord, status)} className="rounded border px-2 py-1 hover:bg-slate-100">{status}</button>)}
                        </div>
                      </details>}
                      {ord.tallyVoucherNo && (
                        <div className="font-mono text-[10px] text-slate-400">{ord.tallyVoucherNo}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-slate-900">
                      {formatInr(ord.totalValueInr, true)}
                    </td>
                    <td className={`py-3 px-3 text-right font-mono font-medium tabular-nums ${pending > 0 ? 'text-[#C8102E]' : 'text-emerald-700'}`}>
                      {pending > 0 ? formatInr(pending, true) : 'Settled'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {pending > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentOrder(ord);
                            setPayAmount(String(pending));
                          }}
                          className="text-xs font-medium text-[#C8102E] hover:underline whitespace-nowrap"
                        >
                          Log Payment
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Paid</span>
                      )}
                    </td>
                  </tr>
                  {getOrderDivision(ord, data.products) === 'Fire Evacuation Lifts' &&
                    <tr><td colSpan={8}><FireLiftProgress order={ord} editable={editable} /></td></tr>}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tally-to-Sales Payment Sync Feed */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Tally-to-Sales Payment Sync Feed</h2>
            <p className="text-[11px] text-slate-500">Accounts voucher entries push instant Paid / Pending / Overdue alerts to assigned sales agents.</p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">{tallyLogs.length} synced vouchers</span>
        </div>
        <div className="divide-y divide-slate-100">
          {tallyLogs.slice(0, 6).map((log) => {
            const agent = data.employees.find((e) => e.id === log.assignedAgentId);
            return (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">
                    {log.customerName} · <span className="font-mono text-slate-600">{log.voucherNumber}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {log.orderNumber} · Alerted <span className="font-medium text-slate-700">{agent?.name ?? 'Sales Agent'}</span> · {log.notes || log.ledgerName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-semibold ${
                      log.paymentStatus === 'Paid'
                        ? 'text-emerald-700'
                        : log.paymentStatus === 'Overdue'
                        ? 'text-[#C8102E]'
                        : 'text-amber-700'
                    }`}
                  >
                    {log.paymentStatus}
                    {log.amountInr > 0 && ` · ${formatInr(log.amountInr, true)}`}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">{log.syncedAt.slice(0, 10)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tally Voucher Entry Modal */}
      {showTallyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleTallySync} className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">TallyPrime Payment Entry Sync</h2>
              <button type="button" onClick={() => setShowTallyModal(false)} aria-label="Close Tally modal" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {tallyErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{tallyErr}</div>}
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-order">Target Sales Order *</label>
                <select
                  id="tally-order"
                  value={tallyOrderId}
                  onChange={(e) => setTallyOrderId(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5"
                >
                  {data.orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} — {o.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-voucher">Tally Voucher No. *</label>
                  <input
                    id="tally-voucher"
                    value={tallyVoucher}
                    onChange={(e) => setTallyVoucher(e.target.value)}
                    placeholder="TLY/RCPT/26-27/..."
                    className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-status">Payment Status</label>
                  <select
                    id="tally-status"
                    value={tallyStatus}
                    onChange={(e) => setTallyStatus(e.target.value as PaymentSyncStatus)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Partial">Partial</option>
                    <option value="Pending">Pending</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-amt">Amount Received (₹)</label>
                  <input
                    id="tally-amt"
                    type="number"
                    value={tallyAmount}
                    onChange={(e) => setTallyAmount(e.target.value)}
                    placeholder="0 for overdue alert"
                    className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-due">Due Date</label>
                  <input
                    id="tally-due"
                    type="date"
                    value={tallyDueDate}
                    onChange={(e) => setTallyDueDate(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 px-2.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-ledger">Tally Ledger Name</label>
                <input
                  id="tally-ledger"
                  value={tallyLedger}
                  onChange={(e) => setTallyLedger(e.target.value)}
                  placeholder="e.g. Lodha Infra Projects — Worli"
                  className="h-9 w-full rounded-md border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1" htmlFor="tally-note">Accounts Remark</label>
                <input
                  id="tally-note"
                  value={tallyNotes}
                  onChange={(e) => setTallyNotes(e.target.value)}
                  placeholder="e.g. Release dispatch gate pass / Follow up balance"
                  className="h-9 w-full rounded-md border border-slate-300 px-3"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowTallyModal(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Sync & Push Alert</button>
            </div>
          </form>
        </div>
      )}

      {paymentOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleLogPayment} className="w-full max-w-sm rounded-lg bg-white border border-slate-200 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Record Payment</h2>
              <button type="button" onClick={() => setPaymentOrder(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="text-slate-600">
                {paymentOrder.orderNumber} · {paymentOrder.customerName}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Amount Received (₹)</label>
                <input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Payment Mode</label>
                <select value={payMode} onChange={(e) => setPayMode(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 px-2.5 bg-white">
                  <option value="NEFT/RTGS">NEFT/RTGS</option>
                  <option value="LC">Letter of Credit (LC)</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">UTR / Reference</label>
                <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. UTR2635..." className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setPaymentOrder(null)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Save Payment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
