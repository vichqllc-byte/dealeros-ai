'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, carName, day, dayTime, nice, usd, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Field, Loading, PageHead, Tag, TextInput } from '@/components/app/ui';

const STATUS: Record<string, string> = { LEAD: 'New lead', ACTIVE: 'Active', WON: 'Bought', LOST: 'Not buying' };
const BLANK = { firstName: '', lastName: '', phone: '', email: '', notes: '' };

function CustomerForm({ initial = BLANK, label, onSave, onCancel }: { initial?: typeof BLANK; label: string; onSave: (body: any) => Promise<void>; onCancel?: () => void }) {
  const [form, setForm] = useState(initial);
  const { busy, error, run } = useAction();
  const set = (key: keyof typeof BLANK) => (value: string) => setForm({ ...form, [key]: value });
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await run(() => onSave({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() || undefined, email: form.email.trim() || undefined, notes: form.notes.trim() || undefined }));
      if (ok) setForm(BLANK);
    }}>
      <Field label="First name"><TextInput required value={form.firstName} onChange={set('firstName')} /></Field>
      <Field label="Last name"><TextInput required value={form.lastName} onChange={set('lastName')} /></Field>
      <Field label="Phone"><TextInput type="tel" value={form.phone} onChange={set('phone')} /></Field>
      <Field label="Email (optional)"><TextInput type="email" value={form.email} onChange={set('email')} /></Field>
      <Field label="What they want" className="sm:col-span-2"><textarea className="field" rows={2} value={form.notes} onChange={(e) => set('notes')(e.target.value)} placeholder="Truck under $6,000, has $2,000 down" /></Field>
      <div className="sm:col-span-2"><ErrorNote>{error}</ErrorNote></div>
      <div className="flex gap-2 sm:col-span-2"><button className="btn btn-gold" disabled={busy}>{label}</button>{onCancel ? <button type="button" className="btn btn-line" onClick={onCancel}>Cancel</button> : null}</div>
    </form>
  );
}

export function Customers() {
  const { data, error, reload } = useApi<any[]>('/api/customers');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;
  const rows = data.filter((c) => `${c.firstName} ${c.lastName} ${c.phone ?? ''} ${c.email ?? ''} ${c.notes ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      <PageHead title="Customers">{!adding ? <button className="btn btn-gold" onClick={() => setAdding(true)}>Add a customer</button> : null}</PageHead>
      {adding ? <section className="panel mb-5"><h2 className="mb-3">New customer</h2><CustomerForm label="Save customer" onCancel={() => setAdding(false)} onSave={async (body) => { await api('/api/customers', 'POST', body); setAdding(false); await reload(); }} /></section> : null}
      {data.length === 0 ? (adding ? null : <Empty title="No customers yet">Add everyone who calls about a car. You can set a reminder to call them back.</Empty>) : (
        <>
          <input className="field mb-4" type="search" aria-label="Search customers" placeholder="Search by name, phone or what they want" value={query} onChange={(e) => setQuery(e.target.value)} />
          {rows.length === 0 ? <Empty title="No customers match" /> : <ul className="divide-y divide-line rounded-lg border border-line bg-white">{rows.map((c) => <li key={c.id}><Link href={`/dealer/customers/${c.id}`} className="flex items-center justify-between gap-4 p-4 hover:bg-gold-wash"><span className="min-w-0"><span className="block font-semibold">{c.firstName} {c.lastName}</span><span className="block truncate text-sm text-mute">{[c.phone, c.notes].filter(Boolean).join(', ') || c.email}</span></span><Tag tone={c.status === 'WON' ? 'go' : c.status === 'ACTIVE' ? 'gold' : 'plain'}>{STATUS[c.status]}</Tag></Link></li>)}</ul>}
        </>
      )}
    </>
  );
}

export function CustomerPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: list, error, reload } = useApi<any[]>('/api/customers');
  const notes = useApi<any[]>('/api/crm/notes');
  const tasks = useApi<any[]>('/api/crm/tasks');
  const deals = useApi<any[]>('/api/deals');
  const sales = useApi<any[]>('/api/sales');
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [task, setTask] = useState({ title: '', dueAt: '' });
  const noteAction = useAction();
  const taskAction = useAction();
  const main = useAction();

  if (!list) return <Loading error={error} retry={reload} />;
  const c = list.find((row) => row.id === id);
  if (!c) return <Empty title="This customer is not here"><Link className="link" href="/dealer/customers">Back to customers</Link></Empty>;
  const mine = (rows: any[] | null) => (rows ?? []).filter((r) => r.customerId === id);
  const myDeals = mine(deals.data);
  const mySales = mine(sales.data);
  const canDelete = deals.data && sales.data && !myDeals.length && !mySales.length;

  return (
    <>
      <p className="mb-2"><Link className="link" href="/dealer/customers">Customers</Link></p>
      <PageHead title={`${c.firstName} ${c.lastName}`} note={`Added ${day(c.createdAt)}`}>
        {c.phone ? <><a className="btn btn-gold" href={`tel:${c.phone}`}>Call {c.phone}</a><a className="btn btn-line" href={`sms:${c.phone}`}>Text</a></> : null}
        {c.email ? <a className="btn btn-line" href={`mailto:${c.email}`}>Email</a> : null}
      </PageHead>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-6">
          <section className="panel">
            <h2>Notes</h2>
            <form className="mt-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (await noteAction.run(() => api('/api/crm/notes', 'POST', { customerId: id, body: note.trim() }))) { setNote(''); await notes.reload(); } }}>
              <textarea className="field" aria-label="New note" rows={2} required value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you talk about?" />
              <ErrorNote>{noteAction.error}</ErrorNote>
              <button className="btn btn-ink justify-self-start" disabled={noteAction.busy || !note.trim()}>Save note</button>
            </form>
            <ul className="mt-4 grid gap-3">{mine(notes.data).map((n) => <li key={n.id} className="border-t border-line pt-3"><p className="whitespace-pre-wrap">{n.body}</p><time className="text-sm text-mute">{dayTime(n.createdAt)}</time></li>)}</ul>
          </section>
          <section className="panel">
            <h2>Deals and sales</h2>
            {myDeals.length + mySales.length === 0 ? <p className="mt-2 text-mute">Nothing yet. <Link className="link" href="/dealer/deals">Start a deal</Link></p> : (
              <ul className="mt-2 grid gap-2">
                {mySales.map((s) => <li key={s.id}><Link className="link" href={`/dealer/sales/${s.id}`}>{carName(s.vehicle)}, {usd(s.salePrice)}</Link> <Tag tone={s.status === 'COMPLETED' ? 'go' : 'plain'}>{s.status === 'COMPLETED' ? 'Sold' : 'Sale in progress'}</Tag></li>)}
                {myDeals.map((d) => <li key={d.id}>{carName(d.vehicle)}{d.amount ? `, ${usd(d.amount)}` : ''} <Tag>{nice(d.stage)}</Tag></li>)}
              </ul>
            )}
          </section>
        </div>
        <div className="grid gap-6">
          <section className="panel">
            {editing ? <CustomerForm label="Save changes" initial={{ firstName: c.firstName, lastName: c.lastName, phone: c.phone ?? '', email: c.email ?? '', notes: c.notes ?? '' }} onCancel={() => setEditing(false)} onSave={async (body) => { await api(`/api/customers/${id}`, 'PATCH', body); setEditing(false); await reload(); }} /> : (
              <>
                <div className="flex items-center justify-between"><h2>Details</h2><button className="link" onClick={() => setEditing(true)}>Edit</button></div>
                {c.notes ? <p className="mt-2 whitespace-pre-wrap">{c.notes}</p> : null}
                <Field label="Status" className="mt-4"><select className="field" value={c.status} disabled={main.busy} onChange={(e) => main.run(async () => { await api(`/api/customers/${id}`, 'PATCH', { status: e.target.value }); await reload(); })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                {canDelete ? <button className="btn btn-stop mt-4" onClick={() => { if (window.confirm(`Delete ${c.firstName} ${c.lastName} and their notes? This cannot be undone.`)) void main.run(async () => { await api(`/api/crm/customers/${id}`, 'DELETE'); router.push('/dealer/customers'); }); }}>Delete customer</button> : null}
                <div className="mt-2"><ErrorNote>{main.error}</ErrorNote></div>
              </>
            )}
          </section>
          <section className="panel">
            <h2>Remind me</h2>
            <form className="mt-3 grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (await taskAction.run(() => api('/api/crm/tasks', 'POST', { customerId: id, title: task.title.trim(), dueAt: new Date(task.dueAt).toISOString() }))) { setTask({ title: '', dueAt: '' }); await tasks.reload(); } }}>
              <Field label="To do"><TextInput required value={task.title} onChange={(title) => setTask({ ...task, title })} placeholder="Call back about the Accord" /></Field>
              <Field label="When"><TextInput required type="datetime-local" value={task.dueAt} onChange={(dueAt) => setTask({ ...task, dueAt })} /></Field>
              <ErrorNote>{taskAction.error}</ErrorNote>
              <button className="btn btn-ink" disabled={taskAction.busy}>Save reminder</button>
            </form>
            <ul className="mt-4 grid gap-2">{mine(tasks.data).filter((t) => t.status === 'PENDING').map((t) => <li key={t.id} className="flex items-center justify-between gap-2 border-t border-line pt-2"><span><span className="block font-medium">{t.title}</span><span className="text-sm text-mute">{t.dueAt ? dayTime(t.dueAt) : 'No date'}</span></span><button className="btn btn-line" onClick={() => taskAction.run(async () => { await api(`/api/crm/tasks/${t.id}`, 'PATCH', { status: 'COMPLETED' }); await tasks.reload(); })}>Done</button></li>)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
