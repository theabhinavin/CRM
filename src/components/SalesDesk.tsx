import { useRef, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

const views = ['Agent 360°', 'Daily report', 'Field visits', 'WhatsApp', 'Order email', 'Handover'];
const field = 'block w-full rounded-lg border border-slate-300 bg-white p-2.5 mt-1 text-sm';
const action = 'rounded-lg bg-[#074e8d] text-white px-4 py-2 text-sm font-medium disabled:opacity-50';

export function SalesDesk({ data }: { data: BootstrapPayload }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState(views[0]);
  const reps = data.employees.filter(e => e.role === 'sales_executive');
  const [id, setId] = useState(reps[0]?.id);
  const [result, setResult] = useState('');
  const [customer, setCustomer] = useState('');
  const [orderId, setOrder] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const agent = reps.find(e => e.id === id) ?? reps[0];
  if (!agent) return null;
  const calls = data.calls.filter(c => c.agentId === agent.id);
  const leads = data.leads.filter(l => l.assignedAgentId === agent.id);
  const quotes = data.quotations.filter(q => q.assignedAgentId === agent.id);
  const orders = data.orders.filter(o => o.assignedAgentId === agent.id);
  const contact = leads.find(l => l.id === customer) ?? leads[0];
  const order = data.orders.find(o => o.id === orderId) ?? data.orders[0];
  const check = agent.lastCheckIn?.consentVerified ? agent.lastCheckIn : undefined;
  const days = [...new Set([...calls.map(c => c.dateTime), ...quotes.map(q => q.createdAt),
    ...leads.map(l => l.createdAt), ...orders.map(o => o.orderDate), check?.timestamp]
    .filter(Boolean).map(d => d!.slice(0,10)))].sort().reverse();
  const day = days.includes(date) ? date : days[0];
  const dailyCalls = calls.filter(c => c.dateTime.startsWith(day));
  const summary = [
    ['Calls', dailyCalls.length], ['New leads', leads.filter(l => l.createdAt.startsWith(day)).length],
    ['Quotes', quotes.filter(q => q.createdAt.startsWith(day)).length],
    ['Orders', orders.filter(o => o.orderDate.startsWith(day)).length],
  ];
  const receiver = reps.find(r => r.id === to && r.id !== agent.id);
  return <section className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm no-print">
    <div className="bg-[#0c1a2e] bg-cover bg-center px-5 py-4 text-white"
      style={{backgroundImage:'linear-gradient(90deg,#0c1a2e 2%,#0c1a2ef5 36%,#0c1a2e40 95%),url(/spartan/hero.webp)'}}>
      <p className="text-[11px] font-bold tracking-[.18em] text-[#ffc107]">SPARTAN INDIA</p>
      <h2 className="text-2xl font-semibold">Sales desk</h2>
      <div className="mt-1 flex flex-wrap gap-x-4 text-xs max-sm:w-48 max-sm:bg-[#0c1a2e]/80">
        <a href="tel:180030000150">1800 3000 0150</a>
        <a href="mailto:marketing@spartanindia.com">marketing@spartanindia.com</a>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 xl:grid-cols-6">
      {views.map(v => <button key={v} onClick={() => {setView(v);setResult('');dialog.current?.showModal()}}
        className="flex items-center justify-between bg-white px-3 py-3 text-xs font-semibold text-[#074e8d] hover:bg-blue-50">
        {v}<ArrowUpRight size={14}/></button>)}
    </div>
    <dialog ref={dialog} aria-label={view} onChange={() => setResult('')}
      className="m-auto w-[94vw] max-w-lg rounded-2xl bg-white p-5 text-sm text-slate-800 shadow-xl backdrop:bg-slate-950/50">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">{view}</h2>
        <button aria-label="Close sales desk" onClick={() => dialog.current?.close()}><X size={20}/></button>
      </div>
      <p className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Demo preview · No live tracking, messages or account changes.</p>
      <div className="space-y-4">
        {view !== 'Order email' && <label className="block">Sales executive
          <select className={field} value={agent.id} onChange={e => {setId(e.target.value);setDate('');setTo('')}}>
            {reps.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>}
        {view === 'Agent 360°' && <>
          <p>{leads.length} leads · {calls.length} calls · {quotes.length} quotes · {orders.length} orders</p>
          <p className="font-semibold">Order value · {formatInr(orders.reduce((s,o) => s + o.totalValueInr,0))}</p>
          <h3 className="font-semibold">Assigned accounts</h3>
          {leads.map(l => <div key={l.id} className="border-t border-slate-200 pt-2">{l.companyName} · {l.status}
            <p className="text-xs text-slate-500">{l.nextFollowUpDate ? 'Follow up '+l.nextFollowUpDate : 'No reminder set'}</p></div>)}
          {!leads.length && <p>No assigned leads in this division.</p>}
        </>}
        {view === 'Daily report' && (day ? <>
          <select aria-label="Activity date" className={field} value={day} onChange={e => setDate(e.target.value)}>
            {days.map(d => <option key={d}>{d}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">{summary.map(([k,v]) => <div key={k} className="rounded-lg bg-blue-50 p-3">{k} · <b>{v}</b></div>)}</div>
          {check?.timestamp.startsWith(day) && <p>Check-in · {check.location}</p>}
          {dailyCalls.map(c => <p key={c.id}><b>{c.companyName}</b> · {c.aiSummary || c.status}</p>)}
        </> : <p>No dated activity.</p>)}
        {view === 'Field visits' && <>
          <p>{agent.visitsThisMonth} visits this month</p>
          <p className="rounded-lg border-l-4 border-[#ffc107] bg-slate-50 p-4">{check ? 'Latest recorded check-in · '+check.location+' · '+check.timestamp.replace('T',' ') : 'No verified check-in yet.'}</p>
          {reps.filter(r => r.id !== agent.id).map(r => <button key={r.id} className="block text-left text-[#074e8d]" onClick={() => setId(r.id)}>{r.name} · {r.visitsThisMonth} visits</button>)}
        </>}
        {view === 'WhatsApp' && (contact ? <>
          <select className={field} aria-label="Customer" value={contact.id} onChange={e => setCustomer(e.target.value)}>
            {leads.map(l => <option key={l.id} value={l.id}>{l.companyName}</option>)}
          </select>
          <textarea key={contact.id} className={field} rows={4} aria-label="Message" defaultValue={'Hello '+contact.contactName+', when would be a good time to discuss your equipment requirements?\n'+agent.name+' · Spartan India'}/>
          <button className={action} onClick={() => setResult('Simulated delivery to '+contact.companyName)}>Simulate message</button>
        </> : <p>No assigned leads. Select another executive.</p>)}
        {view === 'Order email' && (order ? <>
          <select className={field} aria-label="Order" value={order.id} onChange={e => setOrder(e.target.value)}>
            {data.orders.map(o => <option key={o.id} value={o.id}>{o.orderNumber} · {o.customerName}</option>)}
          </select>
          <p>To · marketing@spartanindia.com</p>
          <p>Purchase order {order.poNumber} · {order.customerName}</p>
          <p>{order.siteLocation} · {order.stage} · Received {formatInr(order.paidAmountInr)}</p>
          <button className={action} onClick={() => setResult(order.paidAmountInr > 0 ? 'PO routed · Factory notification simulated' : 'PO routed · Waiting for advance')}>Preview email workflow</button>
        </> : <p>No orders for this division.</p>)}
        {view === 'Handover' && <>
          <label className="block">New owner<select className={field} value={to} onChange={e => setTo(e.target.value)}>
            <option value="">Choose executive</option>
            {reps.filter(r => r.id !== agent.id).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select></label>
          <p>{leads.length} leads · {leads.filter(l => l.nextFollowUpDate).length} scheduled follow-ups</p>
          <button disabled={!receiver || !leads.length} className={action} onClick={() => setResult('Preview for '+receiver?.name+': '+leads.map(l => l.companyName).join(', '))}>Preview transfer</button>
        </>}
        {result && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{result}</p>}
      </div>
    </dialog>
  </section>
}
