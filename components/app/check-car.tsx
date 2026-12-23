'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, carName, miles, toNumber, useAction, useApi } from '@/lib/client';
import { ErrorNote, Field, MoneyInput, PageHead, Tag, TextInput } from '@/components/app/ui';
import { VerdictSticker, type Deal } from '@/components/app/verdict-sticker';

const BLANK = { listingUrl: '', vin: '', mileage: '', price: '', resalePrice: '', repairCost: '', transportCost: '', auctionFees: '' };

type Result = {
  analyzed: boolean;
  vehicle: { id: string; vin: string | null; listingUrl: string | null };
  deal?: Deal;
  report?: { decoded: any; recalls: Array<{ campaignNumber: string; component: string; summary: string }>; risk: { value: { level: string; signals: string[] } } };
};

export function CheckCar() {
  const vehicleId = useSearchParams().get('vehicle');
  const { data: org } = useApi('/api/organization');
  const { data: vehicle } = useApi(vehicleId ? `/api/vehicles/${vehicleId}` : null);
  const [form, setForm] = useState(BLANK);
  const [runAndDrive, setRunAndDrive] = useState(false);
  const [insuranceSeller, setInsuranceSeller] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const { busy, error, run } = useAction();
  const buying = useAction();
  const answer = useRef<HTMLDivElement>(null);
  const [bought, setBought] = useState(false);
  const set = (key: keyof typeof BLANK) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (!org) return;
    setForm((f) => ({ ...f, transportCost: f.transportCost || String(Number(org.defaultTransportCost) || ''), auctionFees: f.auctionFees || String(Number(org.defaultAuctionFees) || '') }));
  }, [org]);

  useEffect(() => {
    if (!vehicle) return;
    const last = vehicle.vinAnalyses[0]?.decodedPayload?.deal as Deal | undefined;
    const text = (n: number | null | undefined) => (n == null ? '' : String(n));
    setForm({
      listingUrl: vehicle.listingUrl ?? '', vin: vehicle.vin ?? '', mileage: text(vehicle.mileage), price: text(last?.price),
      resalePrice: last && !last.resaleIsEstimate ? text(last.resalePrice) : '', repairCost: text(last?.repairCost), transportCost: text(last?.transportCost), auctionFees: text(last?.auctionFees)
    });
    setRunAndDrive(last?.runAndDrive ?? false);
    setInsuranceSeller(last?.insuranceSeller ?? false);
  }, [vehicle]);

  async function check(event: React.FormEvent) {
    event.preventDefault();
    setBought(false);
    await run(async () => {
      setResult(await api<Result>('/api/vehicles/auction-url/analyze', 'POST', {
        listingUrl: form.listingUrl.trim() || undefined,
        vin: form.vin.trim() || undefined,
        mileage: toNumber(form.mileage),
        price: toNumber(form.price),
        resalePrice: toNumber(form.resalePrice),
        repairCost: toNumber(form.repairCost),
        transportCost: toNumber(form.transportCost),
        auctionFees: toNumber(form.auctionFees),
        runAndDrive, insuranceSeller
      }));
      // On a phone the answer sits below the form.
      setTimeout(() => { if (window.innerWidth < 1024) answer.current?.scrollIntoView({ block: 'start' }); }, 50);
    });
  }

  async function buy() {
    if (!result?.deal || result.deal.price == null) return;
    const ok = await buying.run(async () => {
      await api(`/api/vehicles/${result.vehicle.id}`, 'PATCH', { acquisitionCost: result.deal!.price });
      await api(`/api/vehicles/${result.vehicle.id}/stage`, 'POST', { toStage: 'PURCHASE' });
    });
    if (ok) setBought(true);
  }

  const decoded = result?.report?.decoded;
  const recalls = result?.report?.recalls ?? [];
  const warnings = result?.deal ? [
    ...(result.deal.runAndDrive ? [] : ['Not marked Run & Drive. Allow more for repairs and towing.']),
    ...(result.deal.insuranceSeller ? [] : ['Seller is not marked as an insurance company.'])
  ] : [];

  return (
    <>
      <PageHead title="Check a car" note={org ? `Finds the most you can pay and still make ${org.targetRoiPercent}% on what you spend${org.maxPurchasePrice ? `, up to your $${Number(org.maxPurchasePrice).toLocaleString()} limit` : ''}.` : undefined}>
        <Link href="/dealer/settings" className="btn btn-line">Change my buying rules</Link>
      </PageHead>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <form onSubmit={check} className="panel grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="VIN" hint="17 characters. Auction sites often hide part of it until you sign in." className="sm:col-span-2">
              <TextInput value={form.vin} onChange={(v) => set('vin')(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={17} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
            </Field>
            <Field label="Auction link (optional)" hint="Saved with the car so you can get back to the lot." className="sm:col-span-2"><TextInput type="url" value={form.listingUrl} onChange={set('listingUrl')} placeholder="https://www.iaai.com/…" /></Field>
            <Field label="Mileage"><TextInput inputMode="numeric" value={form.mileage} onChange={set('mileage')} /></Field>
            <Field label="Current bid or price"><MoneyInput value={form.price} onChange={set('price')} /></Field>
            <Field label="What you can sell it for" hint="Use local Marketplace prices for the same car. Leave blank for a rough guess." className="sm:col-span-2"><MoneyInput value={form.resalePrice} onChange={set('resalePrice')} /></Field>
          </div>
          <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
            <Field label="Repairs"><MoneyInput value={form.repairCost} onChange={set('repairCost')} /></Field>
            <Field label="Transport"><MoneyInput value={form.transportCost} onChange={set('transportCost')} /></Field>
            <Field label="Auction fees"><MoneyInput value={form.auctionFees} onChange={set('auctionFees')} /></Field>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <label className="flex min-h-11 items-center gap-2.5 font-medium"><input type="checkbox" className="h-5 w-5 accent-[#7d5a08]" checked={runAndDrive} onChange={(e) => setRunAndDrive(e.target.checked)} />Run &amp; Drive</label>
            <label className="flex min-h-11 items-center gap-2.5 font-medium"><input type="checkbox" className="h-5 w-5 accent-[#7d5a08]" checked={insuranceSeller} onChange={(e) => setInsuranceSeller(e.target.checked)} />Insurance company is the seller</label>
          </div>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn btn-gold w-full text-base" disabled={busy || (!form.vin && !form.listingUrl)}>{busy ? 'Checking…' : 'Check this car'}</button>
        </form>

        <div ref={answer} className="grid scroll-mt-20 gap-4">
          {!result ? (
            <div className="rounded-lg border border-dashed border-[#c3c7cd] p-5 text-mute">
              <p className="font-semibold text-ink">Your answer shows here</p>
              <p className="mt-1">Enter the VIN and mileage. You get the most you should pay, what you would make, open recalls, and warning signs in the VIN.</p>
            </div>
          ) : !result.analyzed || !result.deal ? (
            <div className="panel"><p className="font-semibold">Saved, but not checked yet</p><p className="mt-1 text-mute">The link does not show the VIN. Type the VIN above and check again.</p></div>
          ) : (
            <>
              <VerdictSticker deal={result.deal} />
              <div className="grid gap-2 sm:grid-cols-2">
                {bought ? <Link className="btn btn-gold" href={`/dealer/inventory/${result.vehicle.id}`}>Added. Open it</Link>
                  : <button className="btn btn-gold" onClick={buy} disabled={buying.busy || result.deal.price == null} title={result.deal.price == null ? 'Enter the price you paid first' : undefined}>I bought it</button>}
                <Link className="btn btn-line" href={`/dealer/inventory/${result.vehicle.id}`}>Open car page</Link>
              </div>
              <ErrorNote>{buying.error}</ErrorNote>
              <section className="panel">
                <h2>{carName({ ...decoded, year: decoded?.modelYear })}</h2>
                <p className="text-mute">{[decoded?.trim, decoded?.bodyClass, decoded?.engineDisplacementLiters && `${Number(decoded.engineDisplacementLiters).toFixed(1)}L`, decoded?.engineCylinders && `${decoded.engineCylinders} cyl`, decoded?.driveType, miles(toNumber(form.mileage))].filter(Boolean).join(', ')}</p>
                {warnings.length ? <ul className="mt-3 grid gap-1.5">{warnings.map((w) => <li key={w} className="rounded-md bg-gold-wash px-3 py-2 text-gold-deep">{w}</li>)}</ul> : null}
                <h3 className="mt-4 flex items-center gap-2">VIN check <Tag tone={result.report?.risk.value.level === 'High' ? 'stop' : result.report?.risk.value.level === 'Medium' ? 'gold' : 'go'}>{result.report?.risk.value.level} risk</Tag></h3>
                <ul className="mt-1 grid gap-1 text-mute">{result.report?.risk.value.signals.map((s) => <li key={s}>{s}</li>)}</ul>
                <p className="mt-2 text-sm text-mute">This does not show title brands, accidents or liens. Run a history report before you bid.</p>
                <details className="mt-4"><summary className="cursor-pointer font-semibold">{recalls.length === 0 ? 'No recalls found for this model' : `${recalls.length} recall${recalls.length === 1 ? '' : 's'} on this model`}</summary>
                  <ul className="mt-2 grid gap-3">{recalls.map((r) => <li key={r.campaignNumber}><p className="font-semibold">{nicePart(r.component)}</p><p className="text-sm text-mute">{r.summary}</p></li>)}</ul>
                </details>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}

const nicePart = (text: string) => { const s = text.toLowerCase().replace(/:/g, ', '); return s.charAt(0).toUpperCase() + s.slice(1); };
