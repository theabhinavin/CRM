import { useState } from 'react';
import { Printer, ShieldCheck, FileCheck2 } from 'lucide-react';
import { calculateLiftSpec, calculateQuotationTotals } from '../src/lib/crmLogic';
import { money, type Quote, type Client } from './model';
const pics: Record<string, string> = {
  'SBM 42': 'bar-bending-machine-manufacturer',
  'SCM 42': 'bar-cutting-machine-manufacturer',
  'SFL 150': 'firemen-evacuation-lift',
  'SPM 100V': 'single-cage-passenger-material-hoists',
  'SPM 200-200L': 'twin-cage-passenger-material-hoists',
  'SPM 150-150L': 'twin-cage-passenger-material-hoists',
};
export function Builder({ client, id, save }: { client: Client; id: number; save: (q: Quote) => void }) {
  const [kind, set] = useState('Passenger hoist');
  const [input, update] = useState({
    height: 60,
    floors: 20,
    payload: 1000,
    qty: 1,
    freight: 0,
    discount: 0,
  });
  const [lining, toggle] = useState(false);
  const { height, floors, payload, qty, freight, discount } = input;
  const fire = kind === 'Fire lift',
    lift = fire || kind === 'Passenger hoist';
  const spec = calculateLiftSpec({
    division: fire ? 'Fire Evacuation Lifts' : 'Construction Machinery',
    buildingHeightM: height,
    floors,
    payloadKg: payload,
    twinCage: payload > 1000,
  });
  const model = lift ? spec.recommendedModel : kind === 'Bar bending' ? 'SBM 42' : 'SCM 42';
  const locked = fire && client.name === 'L&T Construction';
  const unit = lift
    ? (locked ? 3520000 : spec.basePriceInr) + spec.mastAddonInr + (fire && lining ? 85000 : 0)
    : model === 'SBM 42'
      ? 195000
      : 178000;
  const erection = lift ? spec.erectionInr * qty : 0;
  const totals = calculateQuotationTotals({
    items: [
      {
        model,
        productId: model,
        name: kind,
        imageUrl: null,
        unitPriceInr: unit,
        quantity: qty,
        discountPct: discount,
        specHighlight: '',
      },
    ],
    installationInr: erection,
    freightInr: freight,
    gstPct: 18,
  });
  const approval = discount > 5 || (locked && discount > 0);
  const details = lift
    ? [
        kind,
        height + ' m',
        floors + ' floors',
        fire ? '1,500 kg' : payload + ' kg',
        fire && lining ? 'Steel lining' : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : kind;
  function field(label: string, key: keyof typeof input, min = 0, max = 10000000) {
    return (
      <label>
        {label}
        <input
          type="number"
          inputMode="numeric"
          required
          value={Number.isNaN(input[key]) ? '' : input[key]}
          min={min}
          max={max}
          onChange={(e) => update({ ...input, [key]: e.target.valueAsNumber })}
        />
      </label>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          id,
          model,
          pic: pics[model],
          details,
          unit,
          qty,
          freight,
          erection,
          discount: totals.discountInr,
          gst: totals.gstInr,
          total: totals.grandTotalInr,
          approval,
        });
      }}
    >
      <label>
        Equipment
        <select value={kind} onChange={(e) => set(e.target.value)}>
          {['Passenger hoist', 'Fire lift', 'Bar bending', 'Bar cutting'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <div className="panel split">
        <img
          width="86"
          height="82"
          className="product"
          src={'/spartan/' + pics[model] + '.webp'}
          alt={model}
        />
        <div>
          <b>{model}</b>
          <p>{kind}</p>
          <strong>{money(unit)} / unit</strong>
        </div>
      </div>
      {locked && (
        <p className="hint">
          <ShieldCheck size={16} /> L&amp;T contract rate locked · Demo
        </p>
      )}
      <div className="fields">
        {lift && (
          <>
            {field('Height (m)', 'height', 15, 350)}
            {field('Floors', 'floors', 5, 110)}
            {!fire && (
              <label>
                Capacity
                <select value={payload} onChange={(e) => update({ ...input, payload: +e.target.value })}>
                  {[1000, 1500, 2000].map((v) => (
                    <option value={v} key={v}>
                      {v} kg
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {field(fire ? 'Shafts' : 'Quantity', 'qty', 1, 100)}
        {field('Freight (₹)', 'freight')}
        {field('Discount (%)', 'discount', 0, 100)}
      </div>
      {fire && (
        <label className="check">
          <input type="checkbox" checked={lining} onChange={(e) => toggle(e.target.checked)} /> Steel lining ·
          ₹85,000 per shaft
        </label>
      )}
      <div className="panel">
        <p className="split">
          Installation <b>{money(erection)}</b>
        </p>
        <p className="split">
          GST (18%) <b>{money(totals.gstInr)}</b>
        </p>
        <h3 className="split">
          Total <span>{money(totals.grandTotalInr)}</span>
        </h3>
      </div>
      <button className="primary">{approval ? 'Request demo approval' : 'Preview quotation'}</button>
    </form>
  );
}
export function Sheet({ q, client, approve }: { q: Quote; client: Client; approve: () => void }) {
  return (
    <>
      <article id="sheet" className="panel">
        <div className="split">
          <img width="85" src="/spartan/logo.png" alt="Spartan" />
          <strong>QUOTATION</strong>
        </div>
        <small>Sample quotation · For demonstration only</small>
        <h3>{client.name}</h3>
        <p>
          {client.contact} · {client.area}
        </p>
        <img className="product" width="142" height="125" src={'/spartan/' + q.pic + '.webp'} alt={q.model} />
        <h3>{q.model}</h3>
        <p>{q.details}</p>
        {Object.entries({
          'Unit price': q.unit,
          Discount: -q.discount,
          Freight: q.freight,
          Installation: q.erection,
          'GST (18%)': q.gst,
        }).map(([k, v]) => (
          <p key={k} className="split">
            {k === 'Unit price' ? k + ' × ' + q.qty : k}
            <b>{money(v)}</b>
          </p>
        ))}
        <h2 className="split">
          Total <span>{money(q.total)}</span>
        </h2>
        <small>1800 3000 0150 · marketing@spartanindia.com</small>
        {q.approval && <p>Draft · Pending manager approval</p>}
      </article>
      {q.approval ? (
        <button className="primary" onClick={approve}>
          <FileCheck2 /> Simulate manager approval
        </button>
      ) : (
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          Print / Save as PDF
        </button>
      )}
    </>
  );
}
