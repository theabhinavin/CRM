import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Order, OrderStage } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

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

export const OrdersView: React.FC<OrdersViewProps> = ({ data, ctx, onRefresh }) => {
  const [stageFilter, setStageFilter] = useState('All');
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'NEFT/RTGS' | 'Cheque' | 'LC' | 'UPI'>('NEFT/RTGS');
  const [payRef, setPayRef] = useState('');

  const filtered = data.orders.filter((o) => stageFilter === 'All' || o.stage === stageFilter);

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
    setPaymentOrder(null);
    setPayAmount('');
    setPayRef('');
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sales Orders & Fulfillment</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track lifecycle from PO confirmation through Atgaon production, dispatch, installation, and final payment collection.
          </p>
        </div>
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
                <th className="py-3 px-3 text-right">Total Value</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ord) => {
                const pending = Math.max(0, ord.totalValueInr - ord.paidAmountInr);
                return (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-slate-900">{ord.orderNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">{ord.poNumber} · {ord.orderDate}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{ord.customerName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{ord.siteLocation}</div>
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
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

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
