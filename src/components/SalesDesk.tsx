import { useRef, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { BootstrapPayload } from '../lib/api';
import { formatInr } from '../lib/crmLogic';

const views = ['Agent 360°', 'Daily report', 'GPS & visits', 'WhatsApp', 'Order email', 'Handover'];
const field = 'block w-full rounded-lg border border-slate-300 bg-white p-2.5 mt-1 text-sm';
const action = 'rounded-lg bg-[#074e8d] text-white px-4 py-2 text-sm font-medium disabled:opacity-50';

export function SalesDesk({
  data,
  onTransfer,
  hasTransfers,
  onUndo,
  branch,
}: {
  data: BootstrapPayload;
  branch?: string;
  onTransfer: (ids: string[], from: string, to: string) => void;
  hasTransfers: boolean;
  onUndo: () => void;
}) {
  const [outbox, setOutbox] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const message = useRef<HTMLTextAreaElement>(null);
  function log(text: string) {
    setOutbox((prev) => [text, ...prev].slice(0, 10));
    setResult('Saved in demo outbox');
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState(views[0]);
  const reps = data.employees.filter(
    (e) => e.role === 'sales_executive' && (!branch || e.branchId === branch),
  );
  const [id, setId] = useState(reps[0]?.id);
  const [result, setResult] = useState('');
  const [customer, setCustomer] = useState('');
  const [orderId, setOrder] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const agent = reps.find((e) => e.id === id) ?? reps[0];
  if (!agent) return null;
  const calls = data.calls.filter((c) => c.agentId === agent.id);
  const leads = data.leads.filter((l) => l.assignedAgentId === agent.id);
  const quotes = data.quotations.filter((q) => q.assignedAgentId === agent.id);
  const orders = data.orders.filter((o) => o.assignedAgentId === agent.id);
  const contact = leads.find((l) => l.id === customer) ?? leads[0];
  const order = data.orders.find((o) => o.id === orderId) ?? data.orders[0];
  const check = agent.lastCheckIn?.consentVerified ? agent.lastCheckIn : undefined;
  const days = [
    ...new Set(
      [
        ...calls.map((c) => c.dateTime),
        ...quotes.map((q) => q.createdAt),
        ...leads.map((l) => l.createdAt),
        ...orders.map((o) => o.orderDate),
        check?.timestamp,
      ]
        .filter(Boolean)
        .map((d) => d!.slice(0, 10)),
    ),
  ]
    .sort()
    .reverse();
  const day = days.includes(date) ? date : days[0];
  const dailyCalls = calls.filter((c) => c.dateTime.startsWith(day));
  const summary = [
    ['Calls', dailyCalls.length],
    ['New leads', leads.filter((l) => l.createdAt.startsWith(day)).length],
    ['Quotes', quotes.filter((q) => q.createdAt.startsWith(day)).length],
    ['Orders', orders.filter((o) => o.orderDate.startsWith(day)).length],
  ];
  const open = leads.filter((l) => !['Converted', 'Lost'].includes(l.status));
  const tasks = data.followUps.filter((f) => f.assignedAgentId === agent.id && f.status !== 'Completed');
  const stops = [
    'Branch office',
    check?.location ?? leads[0]?.city ?? 'Project site',
    leads[1]?.companyName ?? 'Customer meeting',
  ];
  const receiver = reps.find((r) => r.id === to && r.id !== agent.id);
  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm no-print">
      <div
        className="bg-[#0c1a2e] bg-cover bg-center px-5 py-4 text-white"
        style={{
          backgroundImage:
            'linear-gradient(90deg,#0c1a2e 2%,#0c1a2ef5 36%,#0c1a2e40 95%),url(/spartan/hero.webp)',
        }}
      >
        <p className="text-[11px] font-bold tracking-[.18em] text-[#ffc107]">SPARTAN INDIA</p>
        <h2 className="text-2xl font-semibold">Sales desk</h2>
        <div className="mt-1 flex flex-wrap gap-x-4 text-xs max-sm:w-48 max-sm:bg-[#0c1a2e]/80">
          <a href="tel:180030000150">1800 3000 0150</a>
          <a href="mailto:marketing@spartanindia.com">marketing@spartanindia.com</a>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-3 xl:grid-cols-6">
        {views.map((v) => (
          <button
            key={v}
            onClick={() => {
              setView(v);
              setResult('');
              setStep(0);
              dialog.current?.showModal();
            }}
            className="flex items-center justify-between bg-white px-3 py-3 text-xs font-semibold text-[#074e8d] hover:bg-blue-50"
          >
            {v}
            <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        aria-label={view}
        onChange={() => setResult('')}
        className="m-auto w-[94vw] max-w-lg rounded-2xl bg-white p-5 text-sm text-slate-800 shadow-xl backdrop:bg-slate-950/50"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">{view}</h2>
          <button aria-label="Close sales desk" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Demo preview · No live tracking, messages or account changes.
        </p>
        <div className="space-y-4">
          {view !== 'Order email' && (
            <label className="block">
              Sales executive
              <select
                className={field}
                value={agent.id}
                onChange={(e) => {
                  setStep(0);
                  setId(e.target.value);
                  setDate('');
                  setTo('');
                }}
              >
                {reps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {view === 'Agent 360°' && (
            <>
              <p>
                {leads.length} leads · {calls.length} calls · {quotes.length} quotes · {orders.length} orders
              </p>
              <p className="font-semibold">
                Order value · {formatInr(orders.reduce((s, o) => s + o.totalValueInr, 0))}
              </p>
              <p>
                {tasks.length} open tasks · {agent.visitsThisMonth} visits this month
              </p>
              {calls.slice(0, 2).map((c) => (
                <p key={c.id} className="bg-slate-50 rounded p-3">
                  <b>
                    {c.companyName} · {c.status}
                  </b>
                  <br />
                  {c.aiSummary}
                </p>
              ))}
              <h3 className="font-semibold">Assigned accounts</h3>
              {leads.map((l) => (
                <div key={l.id} className="border-t border-slate-200 pt-2">
                  {l.companyName} · {l.status}
                  <p className="text-xs text-slate-500">
                    {l.nextFollowUpDate ? 'Follow up ' + l.nextFollowUpDate : 'No reminder set'}
                  </p>
                </div>
              ))}
              {!leads.length && <p>No assigned leads in this division.</p>}
            </>
          )}
          {view === 'Daily report' &&
            (day ? (
              <>
                <select
                  aria-label="Activity date"
                  className={field}
                  value={day}
                  onChange={(e) => setDate(e.target.value)}
                >
                  {days.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  {summary.map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-blue-50 p-3">
                      {k} · <b>{v}</b>
                    </div>
                  ))}
                </div>
                {check?.timestamp.startsWith(day) && <p>Check-in · {check.location}</p>}
                {tasks
                  .filter((f) => f.dueDate.slice(0, 10) <= day)
                  .map((f) => (
                    <p key={f.id}>
                      Follow up · {f.title} · {f.dueDate}
                    </p>
                  ))}
                <button
                  className={action}
                  onClick={() => {
                    const report = [
                      agent.name,
                      day,
                      ...summary.map(([k, v]) => k + ': ' + v),
                      ...dailyCalls.map((c) => c.companyName + ' · ' + c.aiSummary),
                      ...tasks
                        .filter((f) => f.dueDate.slice(0, 10) <= day)
                        .map((f) => 'Follow up: ' + f.title),
                      check?.timestamp.startsWith(day) ? check.location : '',
                    ].join('\n');
                    const link = document.createElement('a');
                    link.href = URL.createObjectURL(new Blob([report], { type: 'text/plain' }));
                    link.download = agent.name + '-' + day + '.txt';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                  }}
                >
                  Download daily report
                </button>
                {dailyCalls.map((c) => (
                  <p key={c.id}>
                    <b>{c.companyName}</b> · {c.aiSummary || c.status}
                  </p>
                ))}
              </>
            ) : (
              <p>No dated activity.</p>
            ))}
          {view === 'GPS & visits' && (
            <>
              <div className="rounded-lg bg-blue-50 p-3">
                <div className="flex justify-between text-xs">
                  <b>Sample GPS route</b>
                  <span>{['09:00', '10:15', '12:30'][step]} IST</span>
                </div>
                <svg viewBox="0 0 300 95" role="img" aria-label="Simulated trip across three stops">
                  <path d="M0 30H300M0 60H300M80 0V95M215 0V95" stroke="white" strokeWidth="10" />
                  <path
                    d="M27 70H80V30H150V60H270"
                    fill="none"
                    stroke="#074e8d"
                    strokeDasharray="5 4"
                    strokeWidth="3"
                  />
                  {[
                    [27, 70],
                    [150, 30],
                    [270, 60],
                  ].map(([x, y], i) => (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={step === i ? 9 : 5}
                      fill={step === i ? '#c8102e' : '#074e8d'}
                      stroke="white"
                      strokeWidth="2"
                    />
                  ))}
                </svg>
                <p className="mb-2">
                  {stops[step]} · {['Checked out', 'Checked in', 'Check-in overdue'][step]}
                </p>
                <button className={action} onClick={() => setStep((step + 1) % 3)}>
                  {step === 2 ? 'Replay route' : 'Next stop'}
                </button>
              </div>
              <p>{agent.visitsThisMonth} visits this month</p>
              <p className="rounded-lg border-l-4 border-[#ffc107] bg-slate-50 p-4">
                {check
                  ? 'Latest recorded check-in · ' + check.location + ' · ' + check.timestamp.replace('T', ' ')
                  : 'No verified check-in yet.'}
              </p>
              {reps
                .filter((r) => r.id !== agent.id)
                .map((r) => (
                  <button
                    key={r.id}
                    className="block text-left text-[#074e8d]"
                    onClick={() => {
                      setId(r.id);
                      setStep(0);
                    }}
                  >
                    {r.name} · {r.visitsThisMonth} visits
                  </button>
                ))}
            </>
          )}
          {view === 'WhatsApp' &&
            (contact ? (
              <>
                <select
                  className={field}
                  aria-label="Customer"
                  value={contact.id}
                  onChange={(e) => setCustomer(e.target.value)}
                >
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.companyName}
                    </option>
                  ))}
                </select>
                <textarea
                  ref={message}
                  key={contact.id}
                  className={field}
                  rows={4}
                  aria-label="Message"
                  defaultValue={
                    'Hello ' +
                    contact.contactName +
                    ', when would be a good time to discuss your equipment requirements?\n' +
                    agent.name +
                    ' · Spartan India'
                  }
                />
                <button
                  className={action}
                  onClick={() =>
                    message.current?.value.trim()
                      ? log('WhatsApp · ' + contact.companyName + ' · ' + message.current.value)
                      : setResult('Enter a message first.')
                  }
                >
                  Simulate message
                </button>
              </>
            ) : (
              <p>No assigned leads. Select another executive.</p>
            ))}
          {view === 'Order email' &&
            (order ? (
              <>
                <select
                  className={field}
                  aria-label="Order"
                  value={order.id}
                  onChange={(e) => setOrder(e.target.value)}
                >
                  {data.orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNumber} · {o.customerName}
                    </option>
                  ))}
                </select>
                <p>To · marketing@spartanindia.com</p>
                <p>
                  Purchase order {order.poNumber} · {order.customerName}
                </p>
                <p>
                  {order.siteLocation} · {order.stage} · Received {formatInr(order.paidAmountInr)}
                </p>
                <button
                  className={action}
                  onClick={() =>
                    log(
                      'Email · ' +
                        order.orderNumber +
                        ' · ' +
                        (order.paidAmountInr > 0
                          ? 'PO routed · Factory notification simulated'
                          : 'PO routed · Waiting for advance'),
                    )
                  }
                >
                  Preview email workflow
                </button>
              </>
            ) : (
              <p>No orders for this division.</p>
            ))}
          {view === 'Handover' && (
            <>
              <label className="block">
                New owner
                <select className={field} value={to} onChange={(e) => setTo(e.target.value)}>
                  <option value="">Choose executive</option>
                  {reps
                    .filter((r) => r.id !== agent.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </label>
              <p>
                {open.length} open leads · {tasks.filter((f) => open.some((l) => l.id === f.leadId)).length}{' '}
                linked tasks
              </p>
              <p className="text-xs text-slate-500">
                Transfer for this browser session until reload. Closed opportunities and call history stay
                with the original executive.
              </p>
              <button
                disabled={!receiver || !open.length}
                className={action}
                onClick={() => {
                  if (!receiver) return;
                  onTransfer(
                    open.map((l) => l.id),
                    agent.id,
                    receiver.id,
                  );
                  setResult(open.length + ' open leads transferred to ' + receiver.name);
                }}
              >
                Transfer in demo
              </button>
              {hasTransfers && (
                <button
                  className="block text-blue-800"
                  onClick={() => {
                    onUndo();
                    setResult('Demo transfers reset');
                  }}
                >
                  Undo all demo transfers
                </button>
              )}
            </>
          )}
          {['WhatsApp', 'Order email'].includes(view) && outbox.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold">Demo outbox</h3>
              {outbox.map((text, i) => (
                <p key={i} className="break-words rounded bg-slate-50 p-2 text-xs">
                  {text}
                </p>
              ))}
            </div>
          )}
          {result && (
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              {result}
            </p>
          )}
        </div>
      </dialog>
    </section>
  );
}
