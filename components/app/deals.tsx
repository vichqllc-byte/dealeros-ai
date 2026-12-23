'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, carName, toNumber, usd, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Field, Loading, MoneyInput, PageHead } from '@/components/app/ui';

const COLUMNS: Array<[string, string]> = [['NEW', 'New'], ['CONTACTED', 'Talked to'], ['QUALIFIED', 'Serious buyer'], ['OFFERED', 'Offer made'], ['NEGOTIATING', 'Negotiating'], ['WON', 'Won'], ['LOST', 'Lost']];

export function Deals() {
  const router = useRouter();
  const deals = useApi<any[]>('/api/deals');
  const { data: customers } = useApi<any[]>('/api/customers');
  const { data: cars } = useApi<any[]>('/api/vehicles');
  const { data: org } = useApi('/api/organization');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ customerId: '', vehicleId: '', amount: '' });
  const create = useAction();
  const change = useAction();
  if (!deals.data) return <Loading error={deals.error} retry={deals.reload} />;

  const update = (id: string, body: unknown) => change.run(async () => { await api(`/api/deals/${id}`, 'PATCH', body); await deals.reload(); });

  return (
    <>
      <PageHead title="Deals" note="Every buyer you are working, and how close they are.">{!adding ? <button className="btn btn-gold" onClick={() => setAdding(true)}>Start a deal</button> : null}</PageHead>
      {adding ? (
        <section className="panel mb-5">
          {customers?.length === 0 ? <p>Add the customer first. <Link className="link" href="/dealer/customers">Go to customers</Link></p> : (
            <form className="grid gap-3 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); if (await create.run(() => api('/api/deals', 'POST', { customerId: form.customerId, vehicleId: form.vehicleId || undefined, amount: toNumber(form.amount) }))) { setForm({ customerId: '', vehicleId: '', amount: '' }); setAdding(false); await deals.reload(); } }}>
              <Field label="Customer"><select required className="field" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}><option value="">Choose one</option>{customers?.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
              <Field label="Car"><select className="field" value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}><option value="">Not decided</option>{cars?.filter((v) => v.inventoryStage !== 'SOLD').map((v) => <option key={v.id} value={v.id}>{carName(v)}</option>)}</select></Field>
              <Field label="Price discussed"><MoneyInput value={form.amount} onChange={(amount) => setForm({ ...form, amount })} /></Field>
              <div className="sm:col-span-3"><ErrorNote>{create.error}</ErrorNote></div>
              <div className="flex gap-2 sm:col-span-3"><button className="btn btn-gold" disabled={create.busy}>Save deal</button><button type="button" className="btn btn-line" onClick={() => setAdding(false)}>Cancel</button></div>
            </form>
          )}
        </section>
      ) : null}
      <div className="mb-3"><ErrorNote>{change.error}</ErrorNote></div>
      {deals.data.length === 0 ? (adding ? null : <Empty title="No deals yet">Start one when a customer is interested in a car.</Empty>) : (
        <div className="grid gap-6">
          {COLUMNS.map(([stage, label]) => {
            const rows = deals.data!.filter((d) => d.stage === stage);
            if (!rows.length) return null;
            return (
              <section key={stage}>
                <h2 className="mb-2">{label} <span className="num font-medium text-mute">{rows.length}, {usd(rows.reduce((s, d) => s + Number(d.amount ?? 0), 0))}</span></h2>
                <ul className="divide-y divide-line rounded-lg border border-line bg-white">
                  {rows.map((d) => (
                    <li key={d.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_100px_190px_auto] sm:items-center">
                      <div className="min-w-0"><Link className="font-semibold hover:underline" href={`/dealer/customers/${d.customerId}`}>{d.customer.firstName} {d.customer.lastName}</Link><p className="truncate text-sm text-mute">{d.vehicle ? carName(d.vehicle) : 'Car not decided'}</p></div>
                      <p className="num font-semibold sm:text-right">{usd(d.amount)}</p>
                      <select className="field" aria-label={`Stage for ${d.customer.firstName} ${d.customer.lastName}`} value={d.stage} disabled={change.busy} onChange={(e) => update(d.id, { stage: e.target.value })}>{COLUMNS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                      {org?.canSell && d.vehicleId && d.amount && stage !== 'LOST' && d.vehicle?.inventoryStage !== 'SOLD' ? <button className="btn btn-line" disabled={change.busy} onClick={() => change.run(async () => { const sale = await api('/api/sales', 'POST', { vehicleId: d.vehicleId, customerId: d.customerId, salePrice: Number(d.amount) }); if (d.stage !== 'WON') await api(`/api/deals/${d.id}`, 'PATCH', { stage: 'WON' }); router.push(`/dealer/sales/${sale.id}`); })}>Do the paperwork</button> : <span />}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
