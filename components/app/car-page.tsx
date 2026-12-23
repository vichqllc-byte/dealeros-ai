'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, carName, day, miles, STAGES, STAGE_LABEL, toNumber, usd, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Field, Figure, Loading, MoneyInput, PageHead, Tag, TextInput } from '@/components/app/ui';
import { VerdictSticker } from '@/components/app/verdict-sticker';

const CHANNELS = ['Facebook Marketplace', 'Craigslist', 'OfferUp', 'My website', 'Other'];

export function CarPage({ id }: { id: string }) {
  const router = useRouter();
  const { data: car, error, reload } = useApi(`/api/vehicles/${id}`);
  const { data: org } = useApi('/api/organization');
  const { data: customers } = useApi<any[]>('/api/customers');
  const move = useAction();
  const details = useAction();
  const pricing = useAction();
  const selling = useAction();
  const listing = useAction();
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [price, setPrice] = useState('');
  const [sale, setSale] = useState({ customerId: '', salePrice: '' });
  const [ad, setAd] = useState({ title: '', extra: '', channel: CHANNELS[0], url: '' });
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (car?.priceRecords[0]) { setPrice(String(Number(car.priceRecords[0].price))); setSale((s) => ({ ...s, salePrice: String(Number(car.priceRecords[0].price)) })); } }, [car]);

  if (!car) return <Loading error={error} retry={reload} />;

  const analysis = car.vinAnalyses[0];
  const deal = analysis?.decodedPayload?.deal;
  const stageIndex = STAGES.indexOf(car.inventoryStage);
  const next = STAGES[stageIndex + 1];
  const paid = car.acquisitionCost == null ? null : Number(car.acquisitionCost);
  const extras = Number(analysis?.repairEstimate ?? 0) + Number(analysis?.transportEstimate ?? 0) + Number(analysis?.feesEstimate ?? 0);
  const asking = car.priceRecords[0] ? Number(car.priceRecords[0].price) : null;
  const profit = asking != null && paid != null ? asking - paid - extras : null;
  const owned = stageIndex > 0;
  const raw = analysis?.decodedPayload ?? {};
  const adText = [
    [car.year, car.make && titled(car.make), car.model, car.trim ?? raw.Trim].filter(Boolean).join(' '),
    asking != null ? `Price: ${usd(asking)}` : null,
    car.mileage != null ? `Mileage: ${car.mileage.toLocaleString()}` : null,
    raw.DisplacementL ? `Engine: ${Number(raw.DisplacementL).toFixed(1)}L${raw.EngineCylinders ? ` ${raw.EngineCylinders} cylinder` : ''}` : null,
    raw.DriveType ? `Drive: ${raw.DriveType}` : null,
    ad.title ? `Title: ${ad.title}` : null,
    ad.extra.trim() ? `\n${ad.extra.trim()}` : null,
    org?.phone || org?.address ? `\n${[org?.name, org?.phone && `Call or text ${org.phone}`, org?.address].filter(Boolean).join('\n')}` : null
  ].filter(Boolean).join('\n');

  const goTo = (toStage: string) => move.run(async () => { await api(`/api/vehicles/${id}/stage`, 'POST', { toStage }); await reload(); });

  return (
    <>
      <p className="mb-2"><Link className="link" href="/dealer/inventory">Inventory</Link></p>
      <PageHead title={carName(car)} note={[car.vin, miles(car.mileage)].filter(Boolean).join(', ')}>
        {car.listingUrl ? <a className="btn btn-line" href={car.listingUrl} target="_blank" rel="noreferrer">Open auction page</a> : null}
        <Link className="btn btn-line" href={{ pathname: '/dealer/check', query: { vehicle: id } }}>{deal ? 'Update the numbers' : 'Check this car'}</Link>
        {car.vin && car.mileage != null ? <a className="btn btn-line" href={`/api/vehicles/${id}/report`}>PDF report</a> : null}
      </PageHead>

      <section className="panel" aria-label="Progress">
        <ol className="flex gap-1 overflow-x-auto pb-1">
          {STAGES.map((s, i) => <li key={s} aria-current={i === stageIndex ? 'step' : undefined} className={`min-w-[86px] flex-1 border-t-4 pt-2 text-sm font-semibold ${i < stageIndex ? 'border-gold text-ink' : i === stageIndex ? 'border-ink text-ink' : 'border-line text-mute'}`}>{STAGE_LABEL[s]}</li>)}
        </ol>
        {car.inventoryStage !== 'SOLD' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {next && next !== 'SOLD' ? <button className="btn btn-gold" disabled={move.busy} onClick={() => goTo(next)}>Move to {STAGE_LABEL[next]}</button> : null}
            {stageIndex > 0 ? <button className="btn btn-line" disabled={move.busy} onClick={() => goTo(STAGES[stageIndex - 1])}>Back to {STAGE_LABEL[STAGES[stageIndex - 1]]}</button> : null}
          </div>
        ) : null}
        <div className="mt-2"><ErrorNote>{move.error}</ErrorNote></div>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-6">
          {owned ? (
            <section className="panel">
              <h2>Money</h2>
              <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure label="You paid" value={usd(paid)} />
                <Figure label="Other costs" value={usd(extras)} />
                <Figure label="Asking price" value={usd(asking)} />
                <Figure label="Profit at asking" value={usd(profit)} tone={profit == null ? undefined : profit >= 0 ? 'go' : 'stop'} />
              </dl>
              {paid == null ? <p className="mt-3 rounded-md bg-gold-wash px-3 py-2 text-gold-deep">Add what you paid under Car details, or your profit will be wrong.</p> : null}
              <form className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); void pricing.run(async () => { await api('/api/inventory/price-records', 'POST', { vehicleId: id, price: toNumber(price) }); await reload(); }); }}>
                <Field label="Set asking price" className="min-w-[180px] flex-1"><MoneyInput value={price} onChange={setPrice} required /></Field>
                <button className="btn btn-ink" disabled={pricing.busy || !price}>Save price</button>
              </form>
              <div className="mt-2"><ErrorNote>{pricing.error}</ErrorNote></div>
              {car.priceRecords.length > 1 ? <p className="mt-2 text-sm text-mute">Earlier prices: {car.priceRecords.slice(1, 5).map((p: any) => `${usd(p.price)} on ${day(p.createdAt)}`).join(', ')}</p> : null}
            </section>
          ) : null}

          {owned && car.inventoryStage !== 'SOLD' ? (
            <section className="panel">
              <h2>Write the ad</h2>
              <p className="mt-1 text-mute">Copy this into Facebook Marketplace or Craigslist, then save the link here.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Title status" hint="Buyers must know this before they come."><select className="field" value={ad.title} onChange={(e) => setAd({ ...ad, title: e.target.value })}><option value="">Choose one</option><option>Clean</option><option>Rebuilt</option><option>Salvage</option></select></Field>
                <Field label="Condition and features"><textarea className="field" rows={3} value={ad.extra} onChange={(e) => setAd({ ...ad, extra: e.target.value })} placeholder="Cold AC, new tires, small dent on left door" /></Field>
              </div>
              <pre className="mt-4 whitespace-pre-wrap rounded-md bg-page p-4 font-sans">{adText}</pre>
              <button className="btn btn-ink mt-3" disabled={!ad.title} onClick={() => navigator.clipboard.writeText(adText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? 'Copied' : ad.title ? 'Copy ad' : 'Choose the title status to copy'}</button>
              <form className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-[230px_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void listing.run(async () => { await api('/api/inventory/listings', 'POST', { vehicleId: id, channel: ad.channel, status: 'PUBLISHED', url: ad.url.trim() || undefined }); setAd({ ...ad, url: '' }); await reload(); }); }}>
                <Field label="Posted on"><select className="field" value={ad.channel} onChange={(e) => setAd({ ...ad, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Link to the ad"><TextInput type="url" value={ad.url} onChange={(url) => setAd({ ...ad, url })} placeholder="https://" /></Field>
                <button className="btn btn-line" disabled={listing.busy}>Save ad</button>
              </form>
              <div className="mt-2"><ErrorNote>{listing.error}</ErrorNote></div>
              {car.listings.length ? <ul className="mt-3 grid gap-2">{car.listings.map((l: any) => <li key={l.id} className="flex flex-wrap items-center gap-3"><Tag tone={l.status === 'PUBLISHED' ? 'go' : 'plain'}>{l.status === 'PUBLISHED' ? 'Live' : 'Taken down'}</Tag>{l.url ? <a className="link" href={l.url} target="_blank" rel="noreferrer">{l.channel}</a> : l.channel}<span className="text-sm text-mute">{day(l.createdAt)}</span>{l.status === 'PUBLISHED' ? <button className="text-sm font-semibold text-mute underline" onClick={() => listing.run(async () => { await api(`/api/inventory/listings/${l.id}`, 'PATCH', { status: 'UNPUBLISHED' }); await reload(); })}>Mark taken down</button> : null}</li>)}</ul> : null}
            </section>
          ) : null}

          {org?.canSell && owned && car.inventoryStage !== 'SOLD' ? (
            <section className="panel">
              <h2>Sell it</h2>
              {customers && customers.length === 0 ? <p className="mt-2 text-mute">Add the buyer first. <Link className="link" href="/dealer/customers">Add a customer</Link></p> : (
                <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_170px_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void selling.run(async () => { const s = await api('/api/sales', 'POST', { vehicleId: id, customerId: sale.customerId, salePrice: toNumber(sale.salePrice) }); router.push(`/dealer/sales/${s.id}`); }); }}>
                  <Field label="Buyer"><select className="field" required value={sale.customerId} onChange={(e) => setSale({ ...sale, customerId: e.target.value })}><option value="">Choose a customer</option>{customers?.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></Field>
                  <Field label="Sale price"><MoneyInput required value={sale.salePrice} onChange={(salePrice) => setSale({ ...sale, salePrice })} /></Field>
                  <button className="btn btn-gold" disabled={selling.busy}>Start sale</button>
                </form>
              )}
              <div className="mt-2"><ErrorNote>{selling.error}</ErrorNote></div>
            </section>
          ) : null}
          {car.sales.length ? <section className="panel"><h2>Sales</h2><ul className="mt-2 grid gap-2">{car.sales.map((s: any) => <li key={s.id}><Link className="link" href={`/dealer/sales/${s.id}`}>{s.customer.firstName} {s.customer.lastName}, {usd(s.salePrice)}</Link> <Tag tone={s.status === 'COMPLETED' ? 'go' : 'plain'}>{s.status === 'COMPLETED' ? 'Sold' : s.status === 'PENDING' ? 'In progress' : 'Cancelled'}</Tag></li>)}</ul></section> : null}
        </div>

        <div className="grid gap-6">
          {deal ? <VerdictSticker deal={deal} /> : <Empty title="No buying numbers yet"><Link className="link" href={{ pathname: '/dealer/check', query: { vehicle: id } }}>Check this car</Link></Empty>}
          <section className="panel">
            <div className="flex items-center justify-between"><h2>Car details</h2>{!edit ? <button className="link" onClick={() => setEdit({ vin: car.vin ?? '', year: String(car.year ?? ''), make: car.make ?? '', model: car.model ?? '', trim: car.trim ?? '', mileage: String(car.mileage ?? ''), acquisitionCost: paid == null ? '' : String(paid), acquisitionSource: car.acquisitionSource ?? '' })}>Edit</button> : null}</div>
            {edit ? (
              <form className="mt-3 grid grid-cols-2 gap-3" onSubmit={async (e) => {
                e.preventDefault();
                const ok = await details.run(async () => { await api(`/api/vehicles/${id}`, 'PATCH', { vin: edit.vin || undefined, year: toNumber(edit.year), make: edit.make || undefined, model: edit.model || undefined, trim: edit.trim || undefined, mileage: toNumber(edit.mileage), acquisitionCost: toNumber(edit.acquisitionCost), acquisitionSource: edit.acquisitionSource || undefined }); await reload(); });
                if (ok) setEdit(null);
              }}>
                <Field label="VIN" className="col-span-2"><TextInput value={edit.vin} maxLength={17} onChange={(v) => setEdit({ ...edit, vin: v.toUpperCase() })} /></Field>
                <Field label="Year"><TextInput inputMode="numeric" value={edit.year} onChange={(year) => setEdit({ ...edit, year })} /></Field>
                <Field label="Make"><TextInput value={edit.make} onChange={(make) => setEdit({ ...edit, make })} /></Field>
                <Field label="Model"><TextInput value={edit.model} onChange={(model) => setEdit({ ...edit, model })} /></Field>
                <Field label="Trim"><TextInput value={edit.trim} onChange={(trim) => setEdit({ ...edit, trim })} /></Field>
                <Field label="Mileage"><TextInput inputMode="numeric" value={edit.mileage} onChange={(mileage) => setEdit({ ...edit, mileage })} /></Field>
                <Field label="What you paid"><MoneyInput value={edit.acquisitionCost} onChange={(acquisitionCost) => setEdit({ ...edit, acquisitionCost })} /></Field>
                <Field label="Where you bought it" className="col-span-2"><TextInput value={edit.acquisitionSource} onChange={(acquisitionSource) => setEdit({ ...edit, acquisitionSource })} placeholder="IAA, Copart, trade-in…" /></Field>
                <div className="col-span-2"><ErrorNote>{details.error}</ErrorNote></div>
                <button className="btn btn-gold" disabled={details.busy}>Save</button><button type="button" className="btn btn-line" onClick={() => setEdit(null)}>Cancel</button>
              </form>
            ) : (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">{([['Bought from', car.acquisitionSource], ['Body', raw.BodyClass], ['Engine', raw.DisplacementL && `${Number(raw.DisplacementL).toFixed(1)}L ${raw.EngineCylinders ? `${raw.EngineCylinders} cyl` : ''}`], ['Drive', raw.DriveType], ['Fuel', raw.FuelTypePrimary], ['Added', day(car.createdAt)]] as Array<[string, string | null]>).filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd>{v}</dd></div>)}</dl>
            )}
            {!edit && car.sales.length === 0 ? <button className="btn btn-stop mt-4" disabled={details.busy} onClick={() => { if (window.confirm(`Delete ${carName(car)}? This cannot be undone.`)) void details.run(async () => { await api(`/api/vehicles/${id}`, 'DELETE'); router.push('/dealer/inventory'); }); }}>Delete car</button> : null}
            {!edit ? <ErrorNote>{details.error}</ErrorNote> : null}
          </section>
        </div>
      </div>
    </>
  );
}

const titled = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
