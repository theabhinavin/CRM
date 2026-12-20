import React, { useMemo, useState } from 'react';
import { Calculator, X, ArrowRight } from 'lucide-react';
import type { DivisionKey, Product } from '../types';
import { calculateLiftSpec, formatInr } from '../lib/crmLogic';

interface LiftCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  defaultDivision?: DivisionKey;
  onApplyProduct: (product: Product, configNote: string) => void;
}

export const LiftCalculatorModal: React.FC<LiftCalculatorModalProps> = ({
  open,
  onClose,
  products,
  defaultDivision = 'Construction Machinery',
  onApplyProduct,
}) => {
  const [division, setDivision] = useState<DivisionKey>(defaultDivision);
  const [buildingHeightM, setBuildingHeightM] = useState(110);
  const [floors, setFloors] = useState(34);
  const [payloadKg, setPayloadKg] = useState(1500);
  const [twinCage, setTwinCage] = useState(true);

  const spec = useMemo(
    () =>
      calculateLiftSpec({
        division,
        buildingHeightM,
        floors,
        payloadKg,
        twinCage,
      }),
    [division, buildingHeightM, floors, payloadKg, twinCage]
  );

  const [shafts, setShafts] = useState(1);
  const [steel, setSteel] = useState(false);
  const [doors, setDoors] = useState(false);
  const unit = spec.basePriceInr + spec.mastAddonInr + (steel ? 85000 : 0) + (doors ? 48000 : 0);
  const valid = buildingHeightM >= 15 && buildingHeightM <= 350 && floors >= 5 &&
    floors <= 110 && Number.isInteger(floors) && payloadKg >= 500 && payloadKg <= 4000;
  const erection = spec.erectionInr * shafts;

  if (!open) return null;

  const matchedProduct =
    products.find((p) => p.id === spec.productId || p.model === spec.recommendedModel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lift-calc-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#C8102E]" />
            <h2 id="lift-calc-title" className="text-base font-semibold text-slate-900">
              Lift / Hoist Parameter Calculator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Division Switch */}
          <div className="grid grid-cols-2 gap-2">
            {(['Construction Machinery', 'Fire Evacuation Lifts'] as DivisionKey[]).map((div) => (
              <button
                disabled={!products.some(p => (p.category === 'Fire Evacuation Lifts') === (div === 'Fire Evacuation Lifts'))}
                key={div}
                type="button"
                onClick={() => setDivision(div)}
                className={`h-9 rounded-md border text-xs font-semibold transition-colors ${
                  division === div
                    ? 'border-[#C8102E] bg-[#C8102E] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {div}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="calc-height">
                Building Height (m)
              </label>
              <input
                id="calc-height"
                type="number"
                min={15}
                max={350}
                value={buildingHeightM}
                onChange={(e) => {
                  const h = Number(e.target.value) || 0;
                  setBuildingHeightM(h);
                  setFloors(Math.max(5, Math.round(h / 3.2)));
                }}
                className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="calc-floors">
                No. of Floors
              </label>
              <input
                id="calc-floors"
                type="number"
                min={5}
                max={110}
                value={floors}
                onChange={(e) => {
                  const f = Number(e.target.value) || 0;
                  setFloors(f);
                  setBuildingHeightM(Math.round(f * 3.2));
                }}
                className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1" htmlFor="calc-payload">
                Capacity (kg) · ~{Math.floor(payloadKg / 75)} persons
              </label>
              <input
                id="calc-payload"
                type="number"
                min={500}
                max={4000}
                step={100}
                value={payloadKg}
                onChange={(e) => setPayloadKg(Number(e.target.value) || 0)}
                className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label>Number of Shafts
              <input type="number" min={1} max={50} value={shafts}
                className="ml-2 w-16 rounded border p-2 font-mono"
                onChange={e => setShafts(Math.max(1, Math.min(50, Math.floor(Number(e.target.value)))))} />
            </label>
            <fieldset className="space-y-1">
              <legend className="font-semibold">Material Add-ons per shaft</legend>
              <label className="block"><input type="checkbox" checked={steel} onChange={e => setSteel(e.target.checked)} /> Stainless lining +₹85,000</label>
              <label className="block"><input type="checkbox" checked={doors} onChange={e => setDoors(e.target.checked)} /> Reinforced doors +₹48,000</label>
            </fieldset>
          </div>
          {division === 'Construction Machinery' && (
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={twinCage}
                onChange={(e) => setTwinCage(e.target.checked)}
                className="h-4 w-4 accent-[#C8102E]"
              />
              <span>Require Twin-Cage high-throughput configuration</span>
            </label>
          )}

          {/* Recommendation Card */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="text-[11px] font-medium text-[#C8102E]">
                  {spec.complianceStandard}
                </div>
                <div className="text-lg font-semibold text-slate-900 mt-0.5">
                  {spec.recommendedModel} — {spec.name}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">{spec.capacityLabel}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Unit price {formatInr(unit)} × {shafts} + erection (ex-GST)</div>
                <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatInr(unit * shafts + erection)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className="rounded bg-white border border-slate-200 p-2.5">
                <div className="text-[10px] font-sans text-slate-500">Mast Sections (1.5m)</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{spec.mastSectionsNeeded} pcs</div>
              </div>
              <div className="rounded bg-white border border-slate-200 p-2.5">
                <div className="text-[10px] font-sans text-slate-500">Wall Tie-Ins</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{spec.tieInCount} sets</div>
              </div>
              <div className="rounded bg-white border border-slate-200 p-2.5">
                <div className="text-[10px] font-sans text-slate-500">Motor Power</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{spec.powerRatingKw} kW</div>
              </div>
              <div className="rounded bg-white border border-slate-200 p-2.5">
                <div className="text-[10px] font-sans text-slate-500">Travel Speed</div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{spec.speedMpm} m/min</div>
              </div>
            </div>

            <div className="text-slate-600 leading-relaxed">{spec.rationale}</div>

            <div className="border-t border-slate-200 pt-2.5 space-y-1 font-mono tabular-nums text-[11px] text-slate-700">
              <div className="flex justify-between">
                <span>Base Machine ({spec.recommendedModel})</span>
                <span>{formatInr(spec.basePriceInr)}</span>
              </div>
              <div className="flex justify-between">
                <span>Extra Height Mast Add-on ({buildingHeightM}m)</span>
                <span>{formatInr(spec.mastAddonInr)}</span>
              </div>
              <div className="flex justify-between">
                <span>Erection, Tie-in & Load Test Estimate</span>
                <span>{formatInr(erection)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700"
          >
            Close
          </button>
          {!valid && <span role="alert" className="text-xs text-red-700">Use 15–350 m, 5–110 floors and 500–4,000 kg.</span>}
          {matchedProduct && (
            <button
              type="button"
              disabled={!valid}
              onClick={() => {
                const note = `Sized via Lift Calculator: ${shafts} shaft(s)${steel ? ", stainless lining" : ""}${doors ? ", reinforced doors" : ""}, ${buildingHeightM}m (${floors} floors), ${payloadKg} kg payload, ${spec.mastSectionsNeeded} mast sections, ${spec.tieInCount} tie-ins (${spec.complianceStandard}).`;
                onApplyProduct({ ...matchedProduct, basePriceInr: unit, dealerPriceInr: unit,
                  quoteSetup: { shafts, erection } }, note);
                onClose();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
            >
              Apply Price to Quote
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
