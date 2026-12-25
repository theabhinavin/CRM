import { createRoot } from 'react-dom/client';
import { useState, useEffect } from 'react';
import {
  House,
  MapPin,
  Users,
  FileText,
  Menu,
  ChevronRight,
  ChevronLeft,
  Bell,
  Mic,
  ScanLine,
  AudioLines,
  CalendarDays,
  Phone,
  Clock3,
  LocateFixed,
  ShieldCheck,
  Navigation,
  ClipboardList,
  IndianRupee,
  Plus,
  Check,
  Download,
  Camera,
  PhoneCall,
  ArrowUpRight,
  Radio,
  Square,
  Play,
  Building2,
  type LucideIcon,
} from 'lucide-react';
import {
  calendarEvent,
  seed,
  restore,
  storeKey,
  bills,
  now,
  money,
  checkVisit,
  matchClient,
  type State,
  type Client,
} from './model';
import { Builder, Sheet } from './QuoteBuilder';
import './style.css';

const tabs: [string, LucideIcon][] = [
  ['Today', House],
  ['Nearby', MapPin],
  ['Clients', Users],
  ['Quotes', FileText],
  ['More', Menu],
];
const quick: [string, LucideIcon, string][] = [
  ['Scan card', ScanLine, 'Scan card'],
  ['Voice lead', Mic, 'Voice lead'],
  ['Meeting', AudioLines, 'Meeting'],
  ['New quote', FileText, 'New quote'],
];
const menu: [string, LucideIcon][] = [
  ['Attendance', ShieldCheck],
  ['GPS tracking', LocateFixed],
  ['Call log', Phone],
  ['Meeting', AudioLines],
  ['Payments', IndianRupee],
  ['Reminders', CalendarDays],
  ['Daily report', ClipboardList],
  ['Install app', Download],
];
const empty: Client = { name: '', contact: '', phone: '', area: '', notes: '', grade: 'B', distance: 0 };
const sample = {
  ...empty,
  name: 'Skyline Infra',
  contact: 'Priya Rao',
  phone: '98••• 30261',
  area: 'Dadar',
  notes: 'Send a hoist proposal.',
};
const voice = {
  ...empty,
  name: 'Apex Builders',
  contact: 'Kabir Jain',
  phone: '98••• 40125',
  area: 'Worli',
  notes: 'Needs two SBM 42 machines. Call on Friday.',
};
const locations = ['Mumbai branch', 'Worli Sea Face', 'Lower Parel'];
const dateLabel = () =>
  new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
function App() {
  const [s, set] = useState(restore);
  const [path, route] = useState(['Today']);
  const page = path.at(-1)!;
  const [id, select] = useState(0);
  const c = s.clients[id];
  const [draft, edit] = useState(empty);
  const [qIndex, chooseQuote] = useState(0);
  const [radius, range] = useState(6);
  const [grade, filter] = useState('All');
  const [query, search] = useState('');
  const [gps, scenario] = useState('ok');
  const [step, move] = useState(0);
  const [notice, tell] = useState('');
  const [started, start] = useState(0);
  const [elapsed, tick] = useState(0);
  const [calendar, setCalendar] = useState('');
  const [saved, finish] = useState(false);
  const [play, playing] = useState(false);
  const [auto, record] = useState(true);
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(s));
    } catch {
      tell('Device storage unavailable. Keep this tab open.');
    }
  }, [s]);
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => tick(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(t);
  }, [started]);
  useEffect(() => {
    window.scrollTo(0, 0);
    start(0);
    tick(0);
    finish(false);
    setCalendar('');
    playing(false);
    tell('');
    scenario('ok');
  }, [page]);
  function go(p: string, i?: number) {
    if (i !== undefined) select(i);
    if (p === 'New client') edit(empty);
    if (p === 'Clients') search('');
    route(tabs.some(([t]) => t === p) ? [p] : [...path, p]);
  }
  const patch = (v: Partial<State>) => set((old) => ({ ...old, ...v }));
  function log(type: string, note: string, v: Partial<State> = {}, client = id) {
    set((old) => ({ ...old, ...v, events: [{ type, id: client, at: now(), note }, ...old.events] }));
  }
  const count = (type: string) => s.events.filter((e) => e.type === type).length;
  const pending = s.tasks.filter((t) => !t.done);
  const picker = (
    <label>
      Customer
      <select
        value={id}
        onChange={(e) => {
          select(+e.target.value);
          tell('');
          finish(false);
          setCalendar('');
        }}
        disabled={!!started}
      >
        {s.clients.map((v, i) => (
          <option key={i} value={i}>
            {v.name}
          </option>
        ))}
      </select>
    </label>
  );
  const actions = (
    <div className="quick">
      {quick.map(([label, Icon, dest]) => (
        <button key={label} onClick={() => go(dest)}>
          <span>
            <Icon size={23} />
          </span>
          {label}
        </button>
      ))}
    </div>
  );
  function row(label: string, Icon: LucideIcon, onClick: () => void, sub = '') {
    return (
      <button key={label} className="row" onClick={onClick}>
        <i>
          <Icon size={20} />
        </i>
        <span>
          <b>{label}</b>
          {sub && <small>{sub}</small>}
        </span>
        <ChevronRight size={17} />
      </button>
    );
  }
  function person(v: Client, i: number) {
    return (
      <button key={i} className="row" onClick={() => go('Customer', i)}>
        <i>{v.name.slice(0, 2).toUpperCase()}</i>
        <span>
          <b>{v.name}</b>
          <small>
            {v.area} · {v.contact}
          </small>
        </span>
        <strong>{v.distance ? v.distance + ' km' : 'New'}</strong>
        <ChevronRight size={16} />
      </button>
    );
  }
  const visitButton = (
    <button className="primary" onClick={() => go('Visit', s.site >= 0 ? s.site : id)}>
      <MapPin />
      {s.site >= 0 ? 'End visit · ' + s.clients[s.site].area : 'Site check-in'}
    </button>
  );
  function taskList(home = false) {
    return (
      <div className="panel list">
        {s.tasks.map((t, i) =>
          home && t.done ? null : (
            <div className="task" key={i}>
              <button onClick={() => go('Customer', t.id)}>
                <strong>{t.when}</strong>
                <span>
                  <b>{s.clients[t.id].name}</b>
                  <small>{t.text}</small>
                </span>
              </button>
              <button
                aria-label={t.done ? 'Reopen task' : 'Complete task'}
                className={'done ' + (t.done ? 'checked' : '')}
                onClick={() =>
                  patch({ tasks: s.tasks.map((v, j) => (i === j ? { ...v, done: !v.done } : v)) })
                }
              >
                {t.done && <Check size={15} />}
              </button>
            </div>
          ),
        )}
        {home && !pending.length && <p>All caught up for today.</p>}
      </div>
    );
  }
  const report = [
    'Spartan India • ' + dateLabel() + ' • Amit Verma',
    'Calls: ' +
      count('Call') +
      ' · Visits: ' +
      count('Visit') +
      ' · Meetings: ' +
      count('Meeting') +
      ' · Quotes: ' +
      count('Quote'),
    ...s.events.map(
      (e) =>
        e.at +
        ' • ' +
        e.type +
        ' • ' +
        (e.type === 'Attendance' ? '' : s.clients[e.id].name + ' • ') +
        e.note,
    ),
    'Open reminders',
    ...pending.map((t) => s.clients[t.id].name + ' • ' + t.text + ' • ' + t.when),
  ].join('\n');
  const visits = s.clients
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => v.distance > 0 && v.distance <= radius && (grade === 'All' || v.grade === grade));
  function capture() {
    if (!started) {
      start(Date.now());
      finish(false);
      tick(0);
      return;
    }
    start(0);
    finish(true);
    if (page === 'Voice lead') {
      edit(voice);
      go('Review lead');
      return;
    }
    const isCall = page === 'Business call';
    log(
      isCall ? 'Call' : 'Meeting',
      (isCall ? 'Outgoing · ' : 'In person · ') +
        elapsed +
        's · ' +
        (isCall && !auto ? 'Log only' : c.notes + ' Next step: send specifications.'),
    );
  }
  const duplicate = matchClient(s.clients, draft);
  const quotesForClient = s.quotes.filter((q) => q.id === id);
  const view = () => {
    switch (page) {
      case 'Today':
        return (
          <>
            <section className="hero">
              <div className="split">
                <span className="eyebrow">{dateLabel()}</span>
                <button onClick={() => go('Attendance')} className="duty">
                  <em className={s.active ? 'green' : ''} />
                  {s.active ? 'On duty' : 'Off duty'}
                  <ChevronRight size={13} />
                </button>
              </div>
              <h1>Hello, Amit</h1>
              <button className="place" onClick={() => go('GPS tracking')}>
                <MapPin size={14} />
                {locations[step]}
                <ChevronRight size={14} />
              </button>
              <div className="metrics">
                {[
                  ['Visits', count('Visit'), 'GPS tracking'],
                  ['Calls', count('Call'), 'Call log'],
                  ['Quotes', count('Quote'), 'Quotes'],
                ].map(([title, value, dest]) => (
                  <button key={title} onClick={() => go(String(dest))}>
                    <b>{value}</b>
                    {title}
                  </button>
                ))}
              </div>
            </section>
            <h2>Quick actions</h2>
            {actions}
            <div className="split">
              <h2>
                Today’s plan <small>{pending.length}</small>
              </h2>
              <button className="link" onClick={() => go('Reminders')}>
                View all <ChevronRight size={15} />
              </button>
            </div>
            {taskList(true)}
            <div className="panel list">
              {row('Nearby customers', Navigation, () => go('Nearby'), 'Explore 4 sites within 6 km')}
              {row('Payment alerts', IndianRupee, () => go('Payments'), '1 overdue invoice')}
              {row('Daily report', ClipboardList, () => go('Daily report'), 'Generated from your activity')}
            </div>
          </>
        );
      case 'More':
        return (
          <>
            <div className="panel split">
              <i>AV</i>
              <div>
                <b>Amit Verma</b>
                <p>Sales Executive · Mumbai</p>
              </div>
              <small>DEMO</small>
            </div>
            <div className="panel list">{menu.map(([title, I]) => row(title, I, () => go(title)))}</div>
            <p>Sample data on this device only. No real calls, GPS, recordings or messages.</p>
            <button
              className="secondary"
              onClick={() => {
                if (confirm('Reset this sales demo on this device?')) {
                  set(seed());
                  move(0);
                  select(0);
                  range(6);
                  filter('All');
                  record(true);
                  go('Today');
                }
              }}
            >
              Reset demo
            </button>
          </>
        );
      case 'Nearby':
      case 'GPS tracking': {
        const track = page === 'GPS tracking';
        return (
          <>
            <p className="hint">
              <Radio size={16} />
              Simulated {track ? 'GPS route' : 'map'} · Mumbai
            </p>
            <div className="map">
              <svg viewBox="0 0 340 235" preserveAspectRatio="none">
                <path fill="#b9e2f6" d="M0 0H60L75 50 32 112 55 180 42 235H0Z" />
                <path fill="#c6e8cb" d="M222 0H310L270 72 217 52Z M86 150l54 20-15 52-52-32Z" />
                <path
                  stroke="#fff"
                  strokeWidth="8"
                  fill="none"
                  d="M80 0L106 61 62 133 105 235M144 0L170 86 119 235M57 45L340 131M49 123L340 207M229 235L190 137 297 0M67 185L340 40M328 0L254 235"
                />
                <path stroke="#ffd280" strokeWidth="5" fill="none" d="M115 0L155 115 253 145 283 235" />
                {track ? (
                  <polyline
                    points="155,115 100,74 245,51"
                    fill="none"
                    stroke="#0874cc"
                    strokeDasharray="6 4"
                    strokeWidth="4"
                  />
                ) : (
                  <circle
                    cx="155"
                    cy="115"
                    r={radius * 17}
                    fill="#1c84d818"
                    stroke="#2f89d9"
                    strokeDasharray="4 4"
                  />
                )}
                <circle
                  cx={track ? [155, 100, 245][step] : 155}
                  cy={track ? [115, 74, 51][step] : 115}
                  r="8"
                  fill="#126cdd"
                  stroke="white"
                  strokeWidth="3"
                />
              </svg>
              {!track &&
                visits.map(({ v, i }) => (
                  <button
                    key={i}
                    aria-label={v.name}
                    style={{ left: [36, 59, 63, 39][i] + '%', top: [41, 38, 64, 86][i] + '%' }}
                    onClick={() => go('Customer', i)}
                  >
                    {v.grade}
                  </button>
                ))}
            </div>
            {track ? (
              <>
                <div className="panel">
                  <small>Sample position · {['09:00', '10:30', '13:30'][step]}</small>
                  <h3>{locations[step]}</h3>
                  <button className="primary" onClick={() => move((step + 1) % 3)}>
                    {step === 2 ? 'Restart route' : 'Next location'}
                  </button>
                </div>
                {visitButton}
                <h2>Visit history</h2>
                {s.events
                  .filter((e) => e.type.startsWith('Visit') || e.type === 'Attendance')
                  .map((e, i) => (
                    <p key={i}>
                      {e.at} · {e.note}
                    </p>
                  ))}
              </>
            ) : (
              <>
                <label>
                  Search radius · {radius} km
                  <input
                    type="range"
                    min="1"
                    max="6"
                    value={radius}
                    onChange={(e) => range(+e.target.value)}
                  />
                </label>
                <div className="chips">
                  {['All', 'A+', 'A', 'B', 'C'].map((g) => (
                    <button className={grade === g ? 'selected' : ''} key={g} onClick={() => filter(g)}>
                      {g}
                    </button>
                  ))}
                </div>
                <div className="panel list">
                  {visits.map(({ v, i }) => person(v, i))}
                  {!visits.length && <p>No sites here. Increase the radius or change category.</p>}
                </div>
              </>
            )}
          </>
        );
      }
      case 'Clients':
        return (
          <>
            <input
              type="search"
              aria-label="Search clients"
              placeholder="Search company, contact or area"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="panel list">
              {s.clients.map(
                (v, i) =>
                  [v.name, v.contact, v.phone, v.area]
                    .join(' ')
                    .toLowerCase()
                    .includes(query.toLowerCase()) && person(v, i),
              )}
            </div>
            <button className="primary" onClick={() => go('New client')}>
              <Plus />
              Add client
            </button>
            {actions}
          </>
        );
      case 'Customer':
        return (
          <>
            <div className="panel">
              <small>
                {c.grade} · {c.area}
              </small>
              <h2>{c.name}</h2>
              <p>
                {c.contact} · {c.phone}
              </p>
              <p>{c.notes}</p>
            </div>
            {visitButton}
            <div className="panel list">
              {row('Business call', PhoneCall, () => go('Business call'))}
              {row('Meeting', Mic, () => go('Meeting'))}
              {row('New quote', FileText, () => go('New quote'))}
              {row('Set reminder', Clock3, () => go('Reminders'))}
              {row('WhatsApp', Phone, () => go('WhatsApp'))}
              {row('Scan purchase order', Camera, () => go('Scan PO'))}
            </div>
            <h2>History</h2>
            {s.events
              .filter((e) => e.id === id && e.type !== 'Attendance')
              .map((e, i) => (
                <p key={i}>
                  {e.type} · {e.note}
                </p>
              ))}
          </>
        );
      case 'Attendance':
        return (
          <>
            <div className="panel">
              <h3>{s.active ? 'On duty since ' + s.start : 'Off duty'}</h3>
              <p>Demo device · AV-01 • Mumbai</p>
              {s.site >= 0 ? (
                <>
                  <p>Check out of the open visit before ending work.</p>
                  {visitButton}
                </>
              ) : (
                <button
                  className="primary"
                  onClick={() =>
                    log('Attendance', s.active ? 'Ended workday' : 'Started workday', {
                      active: !s.active,
                      start: now(),
                    })
                  }
                >
                  {s.active ? 'End workday' : 'Start workday'}
                </button>
              )}
            </div>
            {row('GPS tracking', LocateFixed, () => go('GPS tracking'))}
            {s.site < 0 && (
              <>
                {picker}
                {visitButton}
              </>
            )}
          </>
        );
      case 'Visit':
        return (
          <>
            {s.site < 0 ? picker : <h2>{s.clients[s.site].name}</h2>}
            <p className="hint">
              <ShieldCheck />
              Simulated site boundary · 150 metres
            </p>
            <label>
              Location check
              <select
                value={gps}
                onChange={(e) => {
                  scenario(e.target.value);
                  tell('');
                }}
              >
                <option value="ok">Inside site · 45 m</option>
                <option value="far">Outside site · 600 m</option>
                <option value="mock">Fake GPS</option>
                <option value="fast">Unusual travel time</option>
              </select>
            </label>
            <button
              className="primary"
              onClick={() => {
                const err = checkVisit(gps, s.active);
                if (err) {
                  tell(err);
                  return;
                }
                const next = s.site < 0;
                const target = next ? id : s.site;
                log(
                  next ? 'Visit' : 'Visit ended',
                  (next ? 'Checked in · ' : 'Checked out · ') + s.clients[target].name,
                  { site: next ? id : -1 },
                  target,
                );
                tell(next ? 'Visit started' : 'Visit completed');
              }}
            >
              {s.site < 0 ? 'Check in' : 'Check out'}
            </button>
            {!s.active && (
              <button className="secondary" onClick={() => go('Attendance')}>
                Open attendance
              </button>
            )}
          </>
        );
      case 'Scan card':
      case 'Scan PO': {
        const po = page === 'Scan PO';
        return (
          <>
            {po && picker}
            <p>Simulated camera · Sample document</p>
            <div className="camera">
              <article>
                <Building2 />
                <h3>{po ? c.name : sample.name}</h3>
                {po ? (
                  <>
                    <p>Purchase Order • PO-402</p>
                    <b>SBM 42 × 2</b>
                    <p>₹3,90,000 before tax</p>
                  </>
                ) : (
                  <>
                    <b>Priya Rao · Procurement</b>
                    <p>{sample.phone} · Dadar, Mumbai</p>
                  </>
                )}
              </article>
            </div>
            <button
              className="primary"
              disabled={saved}
              onClick={() => {
                if (po) {
                  log('PO', 'PO-402 · 2 × SBM 42 · ₹3,90,000');
                  finish(true);
                  tell('Sample order attached to ' + c.name);
                } else {
                  edit(sample);
                  go('Review lead');
                }
              }}
            >
              <ScanLine />
              {po ? 'Scan & attach sample PO' : 'Scan sample card'}
            </button>
          </>
        );
      }
      case 'Review lead':
      case 'New client':
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.name.trim() || !draft.contact.trim()) return tell('Enter company and contact.');
              const i = duplicate >= 0 ? duplicate : s.clients.length;
              const clients = [...s.clients];
              clients[i] =
                duplicate >= 0
                  ? {
                      ...clients[i],
                      notes: [...new Set([clients[i].notes, draft.notes])].filter(Boolean).join(' '),
                    }
                  : draft;
              log('Lead', duplicate >= 0 ? 'Existing profile reviewed' : 'Customer added', { clients }, i);
              go('Customer', i);
            }}
          >
            {duplicate >= 0 && (
              <p className="hint">
                Already saved · {s.clients[duplicate].name}. Only new notes will be added.
              </p>
            )}
            {(['name', 'contact', 'phone', 'area', 'notes'] as const).map((key, i) => (
              <label key={key}>
                {['Company', 'Contact person', 'Phone', 'Site / area', 'Requirement'][i]}
                <input
                  required={i < 2}
                  value={draft[key]}
                  onChange={(e) => edit({ ...draft, [key]: e.target.value })}
                />
              </label>
            ))}
            <button className="primary">{duplicate >= 0 ? 'Update existing client' : 'Save customer'}</button>
            <a
              className="secondary"
              download="Spartan-contact.vcf"
              href={
                'data:text/vcard;charset=utf-8,' +
                encodeURIComponent(
                  [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    'FN:' + draft.contact,
                    'ORG:' + draft.name,
                    'TEL:' + draft.phone,
                    'END:VCARD',
                  ].join('\r\n'),
                )
              }
            >
              Download contact card
            </a>
          </form>
        );
      case 'WhatsApp':
        return (
          <>
            {picker}
            <div className="panel">
              <small>SPARTAN INDIA · COMPANY NUMBER</small>
              <p>
                {c.contact} · {c.phone}
              </p>
              <form
                key={id}
                onSubmit={(e) => {
                  e.preventDefault();
                  log('WhatsApp', String(new FormData(e.currentTarget).get('message')));
                  tell('Saved to demo history. No message sent.');
                }}
              >
                <label>
                  Message
                  <textarea
                    name="message"
                    rows={5}
                    required
                    defaultValue={
                      'Hello ' +
                      c.contact +
                      ', ' +
                      (quotesForClient.some((q) => !q.approval)
                        ? 'your quotation is ready for review.'
                        : 'when would be convenient for a site meeting?') +
                      '\nAmit • Spartan India'
                    }
                  />
                </label>
                <button className="primary">Simulate message</button>
              </form>
            </div>
          </>
        );
      case 'Call log':
        return (
          <>
            <label className="check">
              <input type="checkbox" checked={auto} onChange={(e) => record(e.target.checked)} />
              Auto-record · Company SIM 1 (demo)
            </label>
            {picker}
            <button className="primary" onClick={() => go('Business call')}>
              <Phone />
              Start demo call
            </button>
            <div className="panel list">
              {s.events.map(
                (e, i) =>
                  ['Call', 'Missed'].includes(e.type) && (
                    <button className="row" key={i} onClick={() => go('Customer', e.id)}>
                      <i>
                        <PhoneCall size={18} />
                      </i>
                      <span>
                        <b>
                          {s.clients[e.id].name} · {e.at}
                        </b>
                        <small>{e.note}</small>
                      </span>
                    </button>
                  ),
              )}
            </div>
          </>
        );
      case 'Meeting':
      case 'Business call':
      case 'Voice lead': {
        const mic = page === 'Voice lead',
          call = page === 'Business call';
        return (
          <>
            {!mic && picker}
            <div className="panel center">
              <small>
                {call
                  ? 'COMPANY SIM 1 · ' + (auto ? 'AUTO-RECORD ON' : 'LOG ONLY')
                  : 'HINDI · ENGLISH · HINGLISH'}
              </small>
              <h2>
                {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}
              </h2>
              <div className={'wave ' + (started ? 'pulse' : '')}>
                {Array.from({ length: 34 }, (_, i) => (
                  <span
                    key={i}
                    style={{ height: 8 + Math.abs(Math.sin(i * 1.87)) * 32, animationDelay: -i * 0.14 + 's' }}
                  />
                ))}
              </div>
              <p>
                {mic
                  ? '“Met Kabir from Apex Builders in Worli. Needs two SBM 42 machines. Follow up Friday.”'
                  : c.name}
              </p>
              <button className="primary" onClick={capture}>
                {started ? <Square /> : call ? <Phone /> : <Mic />}
                {started
                  ? call
                    ? 'End call'
                    : 'Stop & review'
                  : call
                    ? 'Start demo call'
                    : mic
                      ? 'Start voice demo'
                      : 'Start meeting'}
              </button>
              <small>Simulation only · No microphone, audio or phone access</small>
            </div>
            {saved && (
              <div className="panel">
                <strong>Saved to demo history</strong>
                {(!call || auto) && (
                  <>
                    <h3>{call ? 'Call summary' : 'Meeting notes'}</h3>
                    <p>{c.notes}</p>
                    <button className="link" onClick={() => playing(!play)}>
                      <Play size={16} />
                      {play ? 'Hide' : 'View'} sample transcript
                    </button>
                    {play && (
                      <p>
                        00:04 · {c.contact} — {c.notes}
                        <br />
                        00:17 · Amit — I’ll send the product specifications today.
                      </p>
                    )}
                  </>
                )}
                <button className="secondary" onClick={() => go('Reminders')}>
                  Schedule follow-up
                </button>
              </div>
            )}
          </>
        );
      }
      case 'Quotes':
        return (
          <>
            <button className="primary" onClick={() => go('New quote')}>
              <Plus />
              New quote
            </button>
            <div className="panel list">
              {s.quotes.map((q, i) => (
                <button
                  className="row"
                  key={i}
                  onClick={() => {
                    chooseQuote(i);
                    go('Proposal', q.id);
                  }}
                >
                  <span>
                    <b>{s.clients[q.id].name}</b>
                    <small>
                      {q.model} · {q.approval ? 'Pending approval' : 'Ready'}
                    </small>
                  </span>
                  <strong>{money(q.total)}</strong>
                  <ChevronRight />
                </button>
              ))}
              {!s.quotes.length && <p>No saved quotes yet. Select a machine to calculate a price.</p>}
            </div>
          </>
        );
      case 'New quote':
        return (
          <>
            {picker}
            <Builder
              client={c}
              id={id}
              save={(q) => {
                log('Quote', q.model + ' · ' + money(q.total), { quotes: [q, ...s.quotes] });
                chooseQuote(0);
                route(['Quotes', 'Proposal']);
              }}
            />
          </>
        );
      case 'Proposal':
        return (
          <Sheet
            q={s.quotes[qIndex]}
            client={s.clients[s.quotes[qIndex].id]}
            approve={() =>
              patch({ quotes: s.quotes.map((q, i) => (i === qIndex ? { ...q, approval: false } : q)) })
            }
          />
        );
      case 'Payments':
        return (
          <>
            <p className="hint">
              <Bell />
              Tally payment alerts · Sample data
            </p>
            {bills.map((b) => (
              <div key={b.id} className="panel">
                <div className="split">
                  <b>{s.clients[b.id].name}</b>
                  <strong className={b.status === 'Overdue' ? 'red' : ''}>{b.status}</strong>
                </div>
                <p className="split">
                  {b.invoice}
                  <b>
                    {money(b.amount)} {b.status === 'Paid' ? 'received' : 'due'}
                  </b>
                </p>
                {b.status !== 'Paid' && (
                  <button className="link" onClick={() => go('Reminders', b.id)}>
                    Set reminder <ArrowUpRight size={15} />
                  </button>
                )}
              </div>
            ))}
          </>
        );
      case 'Reminders':
        return (
          <>
            {picker}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const text = String(f.get('task')).trim(),
                  when = String(f.get('date')).replace('T', ' ');
                if (!text) return;
                patch({ tasks: [{ id, text, when, done: false }, ...s.tasks] });
                setCalendar(calendarEvent(c, text, when));
                tell('Reminder saved in the app');
                e.currentTarget.reset();
              }}
            >
              <label>
                Follow-up
                <input required name="task" placeholder="Share specifications" />
              </label>
              <label>
                When
                <input type="datetime-local" name="date" required />
              </label>
              <button className="primary">Add reminder</button>
            </form>
            {calendar && (
              <a
                className="secondary"
                download="spartan-reminder.ics"
                href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendar)}
              >
                Add to phone calendar
              </a>
            )}
            <h2>My tasks</h2>
            {taskList()}
          </>
        );
      case 'Daily report':
        return (
          <>
            <div className="panel">
              <pre>{report}</pre>
            </div>
            <a
              className="primary"
              download={'Spartan-DSR-' + s.date + '.txt'}
              href={'data:text/plain;charset=utf-8,' + encodeURIComponent(report)}
            >
              <Download />
              Download report
            </a>
          </>
        );
      case 'Install app':
        return (
          <div className="panel">
            <h3>Android</h3>
            <p>Open this page in Chrome. Choose Install app or Add to Home screen from the menu.</p>
            <h3>iPhone</h3>
            <p>Open in Safari, tap Share and choose Add to Home Screen.</p>
            <p>This prototype keeps sample data on your device. Open once online before testing offline.</p>
          </div>
        );
    }
  };
  return (
    <div className="app">
      <header>
        {page === 'Today' ? (
          <>
            <img src="/spartan/logo.png" alt="Spartan India" />
            <b>Field Sales</b>
          </>
        ) : (
          <>
            <button aria-label="Back" onClick={() => route(path.length > 1 ? path.slice(0, -1) : ['Today'])}>
              <ChevronLeft />
            </button>
            <h1>{page}</h1>
          </>
        )}
        <button
          aria-label="Payment alerts"
          className="bell"
          onClick={() => {
            patch({ seen: true });
            if (page !== 'Payments') go('Payments');
          }}
        >
          <Bell size={21} />
          {!s.seen && <em />}
        </button>
        <button aria-label="Profile" className="avatar" onClick={() => go('More')}>
          AV
        </button>
      </header>
      <main>
        {s.site >= 0 && page !== 'Visit' && page !== 'Proposal' && (
          <button className="banner" onClick={() => go('Visit', s.site)}>
            Open visit · {s.clients[s.site].area} — Check out
          </button>
        )}
        {view()}
        {notice && (
          <p className="hint" role="status">
            {notice}
          </p>
        )}
        <footer>SPARTAN INDIA · FIELD SALES DEMO</footer>
      </main>
      <nav>
        {tabs.map(([name, I]) => (
          <button key={name} className={path[0] === name ? 'current' : ''} onClick={() => go(name)}>
            <I size={21} />
            {name}
          </button>
        ))}
      </nav>
    </div>
  );
}
createRoot(document.getElementById('app')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register('/sales-app/sw.js')
    .catch(() => console.warn('Offline preview unavailable'));
