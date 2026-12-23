'use client';

import { cloneElement, isValidElement, useId } from 'react';

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: React.ReactElement; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {isValidElement(children) ? cloneElement(children as React.ReactElement<any>, { id, 'aria-describedby': hint ? `${id}-hint` : undefined }) : children}
      {hint ? <p id={`${id}-hint`} className="mt-1 text-sm text-mute">{hint}</p> : null}
    </div>
  );
}

export function TextInput({ value, onChange, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (value: string) => void }) {
  return <input className="field" value={value} onChange={(e) => onChange(e.target.value)} {...props} />;
}

export function MoneyInput({ value, onChange, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute">$</span>
      <input {...props} inputMode="decimal" className="field num pl-7" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))} />
    </div>
  );
}

export function PageHead({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {note ? <p className="mt-1 max-w-[62ch] text-mute">{note}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </header>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-md bg-stop-wash px-3 py-2 text-sm font-medium text-stop">{children}</p> : null;
}

export function Loading({ error, retry }: { error?: string | null; retry?: () => void }) {
  if (error) {
    return (
      <div className="panel grid justify-items-start gap-3">
        <ErrorNote>{error}</ErrorNote>
        {retry ? <button className="btn btn-line" onClick={retry}>Try again</button> : null}
      </div>
    );
  }
  return <p className="py-8 text-mute" role="status">Loading…</p>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-[#c3c7cd] px-5 py-8">
      <p className="font-semibold">{title}</p>
      {children ? <div className="mt-1 max-w-[56ch] text-mute">{children}</div> : null}
    </div>
  );
}

const TONES = { go: 'bg-go-wash text-go', stop: 'bg-stop-wash text-stop', gold: 'bg-gold-wash text-gold-deep', plain: 'bg-page text-mute', ink: 'bg-ink text-gold' } as const;
export type Tone = keyof typeof TONES;

export function Tag({ tone = 'plain', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold ${TONES[tone]}`}>{children}</span>;
}

export const VERDICT: Record<string, { label: string; tone: Tone }> = {
  BUY: { label: 'Buy', tone: 'go' },
  NEGOTIATE: { label: 'Too high', tone: 'gold' },
  WAIT: { label: 'Needs a price', tone: 'plain' },
  PASS: { label: 'Pass', tone: 'stop' }
};

export function VerdictTag({ value }: { value: string | null | undefined }) {
  if (!value || !VERDICT[value]) return <Tag>Not checked</Tag>;
  return <Tag tone={VERDICT[value].tone}>{VERDICT[value].label}</Tag>;
}

export function Figure({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'go' | 'stop' }) {
  return (
    <div>
      <dt className="text-sm text-mute">{label}</dt>
      <dd className={`num text-xl font-bold ${tone === 'go' ? 'text-go' : tone === 'stop' ? 'text-stop' : ''}`}>{value}</dd>
    </div>
  );
}
