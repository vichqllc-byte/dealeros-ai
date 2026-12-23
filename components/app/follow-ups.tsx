'use client';

import { useState } from 'react';
import { api, dayTime, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Field, Loading, PageHead, Tag, TextInput } from '@/components/app/ui';

export function FollowUps() {
  const tasks = useApi<any[]>('/api/crm/tasks');
  const visits = useApi<any[]>('/api/crm/appointments');
  const { data: customers } = useApi<any[]>('/api/customers');
  const [form, setForm] = useState({ kind: 'task', title: '', at: '', customerId: '' });
  const add = useAction();
  const change = useAction();
  if (!tasks.data || !visits.data) return <Loading error={tasks.error ?? visits.error} retry={() => { void tasks.reload(); void visits.reload(); }} />;

  const who = (id: string | null) => { const c = customers?.find((x) => x.id === id); return c ? `${c.firstName} ${c.lastName}${c.phone ? `, ${c.phone}` : ''}` : null; };
  const rows = [
    ...tasks.data.map((t) => ({ kind: 'task', id: t.id, title: t.title, at: t.dueAt, open: t.status === 'PENDING', customer: who(t.customerId) })),
    ...visits.data.map((a) => ({ kind: 'visit', id: a.id, title: a.title, at: a.scheduledAt, open: a.status === 'SCHEDULED', customer: who(a.customerId) }))
  ].sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9'));
  const now = new Date().toISOString();
  const open = rows.filter((r) => r.open);
  const done = rows.filter((r) => !r.open).slice(-10).reverse();
  const url = (r: { kind: string; id: string }) => `/api/crm/${r.kind === 'task' ? 'tasks' : 'appointments'}/${r.id}`;
  const reload = async () => { await Promise.all([tasks.reload(), visits.reload()]); };

  return (
    <>
      <PageHead title="Follow-ups" note="Calls to make and test drives to be ready for." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="lg:order-1 order-2">
          <ErrorNote>{change.error}</ErrorNote>
          {open.length === 0 ? <Empty title="You are all caught up">Add a reminder so nobody who wants a car gets forgotten.</Empty> : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">{open.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0"><p className="font-semibold">{r.title} {r.kind === 'visit' ? <Tag>Appointment</Tag> : null} {r.at && r.at < now ? <Tag tone="stop">Late</Tag> : null}</p><p className="text-sm text-mute">{[r.at ? dayTime(r.at) : 'No date', r.customer].filter(Boolean).join(', ')}</p></div>
                <div className="flex gap-2"><button className="btn btn-line" disabled={change.busy} onClick={() => change.run(async () => { await api(url(r), 'PATCH', { status: 'COMPLETED' }); await reload(); })}>Done</button>{r.kind === 'visit' ? <button className="btn btn-line" disabled={change.busy} onClick={() => change.run(async () => { await api(url(r), 'PATCH', { status: 'NO_SHOW' }); await reload(); })}>No-show</button> : null}<button className="btn btn-stop" disabled={change.busy} onClick={() => change.run(async () => { await api(url(r), 'DELETE'); await reload(); })}>Remove</button></div>
              </li>
            ))}</ul>
          )}
          {done.length ? <details className="mt-5"><summary className="cursor-pointer font-semibold">Finished</summary><ul className="mt-2 grid gap-1 text-mute">{done.map((r) => <li key={r.id}>{r.title}{r.at ? `, ${dayTime(r.at)}` : ''}</li>)}</ul></details> : null}
        </section>
        <form className="panel order-1 grid gap-3 lg:order-2" onSubmit={async (e) => {
          e.preventDefault();
          const at = new Date(form.at).toISOString();
          const common = { title: form.title.trim(), customerId: form.customerId || undefined };
          if (await add.run(() => form.kind === 'task' ? api('/api/crm/tasks', 'POST', { ...common, dueAt: at }) : api('/api/crm/appointments', 'POST', { ...common, scheduledAt: at }))) { setForm({ ...form, title: '', at: '', customerId: '' }); await reload(); }
        }}>
          <h2>Add one</h2>
          <Field label="Type"><select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="task">Reminder</option><option value="visit">Test drive or appointment</option></select></Field>
          <Field label="What"><TextInput required value={form.title} onChange={(title) => setForm({ ...form, title })} /></Field>
          <Field label="When"><TextInput required type="datetime-local" value={form.at} onChange={(at) => setForm({ ...form, at })} /></Field>
          <Field label="Customer (optional)"><select className="field" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}><option value="">None</option>{customers?.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
          <ErrorNote>{add.error}</ErrorNote>
          <button className="btn btn-gold" disabled={add.busy}>Save</button>
        </form>
      </div>
    </>
  );
}
