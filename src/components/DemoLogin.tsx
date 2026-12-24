import { useState } from 'react';
import type { Employee } from '../types';

export function DemoLogin({
  employees,
  onEnter,
  onCancel,
}: {
  employees: Employee[];
  onEnter: (e: Employee) => void;
  onCancel: () => void;
}) {
  const people = employees.filter((e) =>
    ['super_admin', 'management', 'sales_manager', 'branch_manager', 'sales_executive'].includes(e.role),
  );
  const [id, setId] = useState(people[0]?.id);
  const [error, setError] = useState(false);
  const person = people.find((e) => e.id === id);
  return (
    <div className="min-h-dvh bg-[#0C1A2E] grid place-items-center p-4">
      <form
        className="max-w-sm w-full space-y-5 rounded-xl bg-white p-7 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (person && new FormData(e.currentTarget).get('pin') === '2026') onEnter(person);
          else setError(true);
        }}
      >
        <img src="/spartan/logo.png" alt="Spartan India" className="h-14" />
        <h1 className="text-2xl font-semibold">Demo sign-in</h1>
        <p className="text-slate-600">
          Select a sample profile to see its sales records. This is a preview only. Use demo PIN <b>2026</b>.
        </p>
        <label className="block">
          Employee
          <select
            className="w-full p-2 border rounded mt-1"
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.role.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Demo PIN
          <input
            name="pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            required
            className="mt-1 w-full border p-2 rounded"
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            Use the demo PIN 2026.
          </p>
        )}
        <button className="block w-full rounded bg-[#074e8d] text-white py-3">Sign in</button>
        <button type="button" onClick={onCancel}>
          Back to shared demo
        </button>
      </form>
    </div>
  );
}
