'use client';

import { useId, useState } from 'react';
import { cn } from '@/lib/utils';

export const usd = (n: number | null | undefined) => (n == null ? 'Not set' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n));
export const day = (s: string | null | undefined) => (s ? new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Not set');
export const nice = (s: string) => { const t = s.toLowerCase().replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const toNumber = (s: string | undefined) => { const t = (s ?? '').replace(/[$,%\s]/g, ''); return t === '' ? undefined : Number(t); };

export type Act = (name: string, body: unknown) => Promise<boolean>;
export const inputClass = 'min-h-11 w-full rounded-lg border border-border bg-white px-3 py-2 text-base sm:text-sm';

export function Panel({ title, note, children, className }: { title?: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-6', className)}>
      {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
      {note ? <p className="mt-1 text-sm text-neutral-600">{note}</p> : null}
      <div className={title || note ? 'mt-4' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, note, alert }: { label: string; value: string | number; note?: string; alert?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-white p-3 sm:p-4">
      <div className="text-xs text-neutral-600">{label}</div>
      <div className={cn('mt-1 text-xl font-bold tabular-nums sm:text-2xl', alert && 'text-red-700')}>{value}</div>
      {note ? <div className="mt-0.5 text-xs text-neutral-600">{note}</div> : null}
    </div>
  );
}

export const Stats = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600">{children}</p>;
export const Chip = ({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'good' | 'bad' | 'gold' }) => (
  <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', { plain: 'bg-neutral-100 text-neutral-700', good: 'bg-green-100 text-green-900', bad: 'bg-red-100 text-red-900', gold: 'bg-amber-100 text-amber-900' }[tone])}>{children}</span>
);

export function Line({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return <div className={cn('flex justify-between gap-4 py-1.5 text-sm', strong && 'border-t border-border font-semibold')}><span className={strong ? '' : 'text-neutral-600'}>{label}</span><span className="text-right tabular-nums">{value}</span></div>;
}

export function Item({ title, sub, right, chips, children, open }: { title: string; sub?: string; right?: React.ReactNode; chips?: React.ReactNode; children?: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-xl border border-border bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 p-3 sm:p-4">
        <span className="min-w-0"><span className="block break-words font-semibold">{title}</span>{sub ? <span className="block break-words text-sm text-neutral-600">{sub}</span> : null}{chips ? <span className="mt-1.5 flex flex-wrap gap-1.5">{chips}</span> : null}</span>
        <span className="flex shrink-0 items-center gap-2 text-right font-semibold tabular-nums">{right}<span aria-hidden className="text-neutral-500 transition-transform group-open:rotate-90">›</span></span>
      </summary>
      <div className="border-t border-border p-3 sm:p-4">{children}</div>
    </details>
  );
}

export function Btn({ tone = 'main', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'main' | 'plain' | 'danger' }) {
  return <button type="button" {...props} className={cn('inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50', { main: 'bg-primary text-white', plain: 'border border-border bg-white text-foreground', danger: 'border border-red-300 bg-white text-red-700' }[tone], className)} />;
}
export const LinkBtn = ({ href, children, blank }: { href: string; children: React.ReactNode; blank?: boolean }) => (
  <a href={href} target={blank ? '_blank' : undefined} rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold">{children}</a>
);

/** A destructive button that asks once, on the page, before acting. */
export function ConfirmBtn({ label, question, onYes, busy }: { label: string; question: string; onYes: () => void; busy?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Btn tone="danger" disabled={busy} onClick={() => setAsking(true)}>{label}</Btn>;
  return (
    <span className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-red-50 p-3 text-sm">
      <span className="w-full">{question}</span>
      <Btn className="bg-red-700" disabled={busy} onClick={() => { setAsking(false); onYes(); }}>Yes, {label.toLowerCase()}</Btn>
      <Btn tone="plain" onClick={() => setAsking(false)}>Keep it</Btn>
    </span>
  );
}

export type Field = { name: string; label: string; type?: 'text' | 'money' | 'number' | 'date' | 'select' | 'area' | 'tel' | 'email'; options?: Array<string | [string, string]>; required?: boolean; value?: string | number | null; hint?: string; blank?: string };

export function FieldInput({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const uid = useId();
  const common = { id: uid, value, required: field.required, className: inputClass, onChange: (e: React.ChangeEvent<any>) => onChange(e.target.value) };
  return (
    <div>
      <label htmlFor={uid} className="mb-1 block text-sm font-medium">{field.label}{field.required ? '' : <span className="font-normal text-neutral-500"> (optional)</span>}</label>
      {field.type === 'select' ? (
        <select {...common}>{field.required && field.value ? null : <option value="">{field.blank ?? 'Choose'}</option>}{field.options?.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>
      ) : field.type === 'area' ? <textarea {...common} rows={3} /> : (
        <input {...common} type={field.type === 'date' || field.type === 'tel' || field.type === 'email' ? field.type : 'text'} inputMode={field.type === 'money' ? 'decimal' : field.type === 'number' ? 'numeric' : undefined} placeholder={field.type === 'money' ? '$0' : undefined} />
      )}
      {field.hint ? <p className="mt-1 text-xs text-neutral-600">{field.hint}</p> : null}
    </div>
  );
}

/** Turns form text into what the server expects; empty boxes are left out. */
export function QuickForm({ fields, button, action, act, extra, busy, columns = 2 }: { fields: Field[]; button: string; action: string; act: Act; extra?: Record<string, unknown>; busy: boolean; columns?: 1 | 2 | 3 }) {
  const start = () => Object.fromEntries(fields.map((f) => [f.name, f.value == null ? '' : String(f.value)]));
  const [values, setValues] = useState<Record<string, string>>(start);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body: Record<string, unknown> = { ...extra };
    for (const f of fields) {
      const raw = (values[f.name] ?? '').trim();
      if (!raw) continue;
      if (f.type === 'money' || f.type === 'number') {
        const num = toNumber(raw);
        if (num == null || Number.isNaN(num)) { setProblem(`${f.label}: numbers only`); return; }
        body[f.name] = num;
      } else body[f.name] = raw;
    }
    setProblem(null);
    if (await act(action, body)) setValues(start());
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className={cn('grid gap-3', columns === 2 && 'sm:grid-cols-2', columns === 3 && 'sm:grid-cols-3')}>
        {fields.map((f) => <div key={f.name} className={f.type === 'area' ? 'sm:col-span-full' : ''}><FieldInput field={f} value={values[f.name] ?? ''} onChange={(v) => setValues((old) => ({ ...old, [f.name]: v }))} /></div>)}
      </div>
      {problem ? <p className="text-sm text-red-700">{problem}</p> : null}
      <div><Btn type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? 'Saving…' : button}</Btn></div>
    </form>
  );
}

export function AddBox({ label, children, open: startOpen = false }: { label: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={startOpen} className="rounded-2xl border border-border bg-white shadow-sm">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 font-semibold text-primary sm:px-6"><span aria-hidden className="text-xl">+</span>{label}</summary>
      <div className="border-t border-border p-4 sm:p-6">{children}</div>
    </details>
  );
}
