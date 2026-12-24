import { useState } from 'react';
import { calculateQuotationTotals, formatInr } from '../lib/crmLogic';
import type { Quotation } from '../types';

type Revision = {
  number: number;
  author: string;
  reason: string;
  freight: number;
  total: number;
  date: string;
};

export function RevisionHistory({
  quote,
  author,
  canEdit,
}: {
  quote: Quotation;
  author: string;
  canEdit: boolean;
}) {
  const key = 'spartan.revisions.' + quote.id + '.' + quote.revision;
  const [rows, setRows] = useState<Revision[]>(() => JSON.parse(sessionStorage.getItem(key) || '[]'));
  const [freight, setFreight] = useState(String(rows.at(-1)?.freight ?? quote.freightInr));
  const [reason, setReason] = useState('');
  const total = calculateQuotationTotals({ ...quote, freightInr: Number(freight) }).grandTotalInr;
  return (
    <details className="no-print rounded-lg bg-blue-50 p-3">
      <summary className="cursor-pointer font-semibold text-blue-900">
        Revision history · {rows.length} demo drafts
      </summary>
      <p className="mt-2">
        Original shown below · Rev {quote.revision} · {formatInr(quote.grandTotalInr)}
      </p>
      {rows.map((r, i) => (
        <div key={r.number} className="mt-2 border-t border-blue-200 pt-2 break-words">
          <b>
            Rev {r.number} · {r.author}
          </b>{' '}
          · {r.date}
          <p>
            Freight {formatInr(rows[i - 1]?.freight ?? quote.freightInr)} → {formatInr(r.freight)} · Total{' '}
            {formatInr(r.total)}
          </p>
          {r.reason}
        </div>
      ))}
      {canEdit && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim() || !Number.isFinite(total)) return;
            const next = [
              ...rows,
              {
                number: quote.revision + rows.length + 1,
                author,
                reason: reason.trim(),
                date: new Date().toLocaleString('en-IN'),
                freight: Number(freight),
                total,
              },
            ];
            sessionStorage.setItem(key, JSON.stringify(next));
            setRows(next);
            setReason('');
          }}
        >
          <p>
            Try a freight revision in this tab. The approved price, original PDF and order stay unchanged.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label>
              Freight ₹{' '}
              <input
                required
                className="w-24 rounded border bg-white p-2"
                type="number"
                min="0"
                value={freight}
                onChange={(e) => setFreight(e.target.value)}
              />
            </label>
            <input
              required
              aria-label="Revision reason"
              placeholder="Reason for change"
              className="rounded border bg-white p-2"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <button
              disabled={!reason.trim()}
              className="rounded bg-blue-900 px-3 py-2 text-white disabled:opacity-50"
            >
              Save draft · {formatInr(total)}
            </button>
          </div>
        </form>
      )}
    </details>
  );
}
