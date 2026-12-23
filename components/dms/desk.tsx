'use client';

import { useState } from 'react';
import { computeDeal, dealProfit, installment, type AddOn, type Frequency } from '@/lib/dms/math';
import type { PanelProps } from '@/components/dms/dms-app';
import { AddBox, Btn, Chip, ConfirmBtn, Empty, FieldInput, Item, Line, LinkBtn, day, nice, toNumber, usd, type Field } from '@/components/dms/ui';

const TYPES: Record<string, string> = { CASH: 'Cash', BANK: 'Outside lender', BHPH: 'You finance it' };
const FREQ: Array<[string, string]> = [['WEEKLY', 'Every week'], ['BIWEEKLY', 'Every 2 weeks'], ['MONTHLY', 'Every month']];
const START = { vehicleId: '', customerId: '', saleType: 'CASH', salePrice: '', taxRate: '6.25', titleFees: '', docFee: '', downPayment: '', tradeAllowance: '', tradePayoff: '', tradeVehicle: '', tradeVin: '', lenderName: '', apr: '', paymentCount: '', frequency: 'BIWEEKLY', firstDueAt: '' };
type Form = typeof START;

export function Desk({ data, act, busy, go }: PanelProps) {
  const [form, setForm] = useState<Form>(START);
  const [addOns, setAddOns] = useState<Array<{ name: string; price: string; cost: string }>>([]);
  const [saleDates, setSaleDates] = useState<Record<string, string>>({});
  const stock = data.vehicles.filter((v) => v.inStock);
  const car = stock.find((v) => v.id === form.vehicleId);
  const num = (k: keyof Form) => { const v = toNumber(form[k]); return v && Number.isFinite(v) ? v : 0; };
  const parsedAddOns: AddOn[] = addOns.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), price: toNumber(a.price) || 0, cost: toNumber(a.cost) || 0 }));
  const deal = { salePrice: num('salePrice'), taxRate: num('taxRate'), titleFees: num('titleFees'), docFee: num('docFee'), addOns: parsedAddOns, tradeAllowance: num('tradeAllowance'), tradePayoff: num('tradePayoff'), downPayment: num('downPayment') };
  const t = computeDeal(deal);
  const financed = form.saleType !== 'CASH';
  const frequency = (form.saleType === 'BHPH' ? form.frequency : 'MONTHLY') as Frequency;
  const payment = financed && t.balance > 0 && num('paymentCount') ? installment(t.balance, num('apr'), num('paymentCount'), frequency) : 0;
  const profit = car ? dealProfit({ ...deal, addOnTotal: t.addOnTotal, addOnCost: t.addOnCost, vehicleCost: car.totalCost }) : 0;

  const field = (name: keyof Form, label: string, extra: Partial<Field> = {}) => <FieldInput field={{ name, label, ...extra }} value={form[name]} onChange={(v) => setForm((old) => {
    const next = { ...old, [name]: v };
    if (name === 'vehicleId') { const picked = stock.find((x) => x.id === v); next.salePrice = picked?.askingPrice ? String(picked.askingPrice) : ''; }
    return next;
  })} />;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const text = (k: keyof Form) => form[k].trim() || undefined;
    const ok = await act('desk', {
      ...deal, vehicleId: form.vehicleId, customerId: form.customerId, saleType: form.saleType,
      tradeVehicle: text('tradeVehicle'), tradeVin: text('tradeVin'), lenderName: form.saleType === 'BANK' ? text('lenderName') : undefined,
      apr: financed ? num('apr') : 0, paymentCount: financed ? toNumber(form.paymentCount) : undefined, frequency, firstDueAt: form.saleType === 'BHPH' ? text('firstDueAt') : undefined
    });
    if (ok) { setForm(START); setAddOns([]); }
  }

  const open = data.sales.filter((s) => s.status === 'PENDING'), done = data.sales.filter((s) => s.status === 'COMPLETED');
  const detail = (s: (typeof data.sales)[number]) => (
    <>
      <Line label="Price" value={usd(s.salePrice)} />
      {s.addOns.map((a) => <Line key={a.name} label={a.name} value={usd(a.price)} />)}
      <Line label="Doc fee" value={usd(s.docFee)} /><Line label="Title and state fees" value={usd(s.titleFees)} /><Line label={`Sales tax (${s.taxRate}% of ${usd(s.taxable)})`} value={usd(s.taxAmount)} />
      <Line label="Total" value={usd(s.total)} strong />
      {s.trade ? <><Line label={`Trade-in: ${s.trade.label}`} value={`-${usd(s.trade.allowance)}`} /><Line label="Owed on trade-in" value={usd(s.trade.payoff)} /></> : null}
      <Line label="Down payment" value={`-${usd(s.downPayment)}`} /><Line label={s.terms ? 'Amount financed' : 'Balance due'} value={usd(s.balance)} strong />
      {s.terms ? <Line label={`${s.terms.paymentCount} payments, ${nice(s.terms.frequency)}, ${s.terms.apr}%`} value={usd(s.terms.paymentAmount)} /> : null}
      <Line label={s.costKnown ? 'Your profit on this car' : 'Your profit (purchase price missing)'} value={usd(s.profit)} />
    </>
  );

  return (
    <>
      <AddBox label="Write a new deal" open={!data.sales.length}>
        {!stock.length || !data.customers.length ? (
          <div className="grid gap-3"><Empty>You need {!stock.length ? 'a car in stock' : ''}{!stock.length && !data.customers.length ? ' and ' : ''}{!data.customers.length ? 'a customer' : ''} first.</Empty>
            <div className="flex flex-wrap gap-2">{!stock.length ? <Btn onClick={() => go('inventory')}>Add a car</Btn> : null}{!data.customers.length ? <Btn tone="plain" onClick={() => go('customers')}>Add a customer</Btn> : null}</div></div>
        ) : (
          <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_300px]">
            <div className="grid gap-5">
              <div className="grid gap-3 sm:grid-cols-2">
                {field('vehicleId', 'Car', { type: 'select', required: true, options: stock.map((v) => [v.id, `${v.name}${v.stockNumber ? ` #${v.stockNumber}` : ''}${v.askingPrice ? `, ${usd(v.askingPrice)}` : ''}`]) })}
                {field('customerId', 'Customer', { type: 'select', required: true, options: data.customers.map((c) => [c.id, c.name]) })}
                {field('salePrice', 'Sale price', { type: 'money', required: true })}
                {field('saleType', 'How are they paying?', { type: 'select', required: true, value: 'CASH', options: Object.entries(TYPES) })}
                {field('downPayment', 'Down payment', { type: 'money' })}
                {field('taxRate', 'Sales tax %', { type: 'money', hint: 'Texas motor vehicle tax is 6.25%. Change it for another state.' })}
                {field('docFee', 'Doc fee', { type: 'money' })}
                {field('titleFees', 'Title, registration, state fees', { type: 'money' })}
              </div>
              {financed ? (
                <div className="grid gap-3 rounded-xl bg-neutral-50 p-4 sm:grid-cols-2">
                  <h3 className="font-semibold sm:col-span-full">Financing</h3>
                  {form.saleType === 'BANK' ? field('lenderName', 'Lender') : null}
                  {field('apr', 'Interest rate %', { type: 'money', required: true })}
                  {field('paymentCount', 'Number of payments', { type: 'number', required: true })}
                  {form.saleType === 'BHPH' ? <>{field('frequency', 'How often', { type: 'select', required: true, value: 'BIWEEKLY', options: FREQ })}{field('firstDueAt', 'First payment date', { type: 'date', required: true })}
                    <p className="text-sm text-neutral-700 sm:col-span-full">Financing cars yourself needs a state license (in Texas, from the OCCC) and has rate limits. Confirm yours before you use this with a real customer.</p></> : null}
                </div>
              ) : null}
              <details className="rounded-xl bg-neutral-50 p-4"><summary className="min-h-6 cursor-pointer font-semibold">Trade-in</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">{field('tradeVehicle', 'Year, make, model')}{field('tradeVin', 'VIN', { hint: 'With a VIN, the trade goes into your inventory when the deal is finished.' })}{field('tradeAllowance', 'You allow', { type: 'money' })}{field('tradePayoff', 'They still owe on it', { type: 'money' })}</div>
              </details>
              <details className="rounded-xl bg-neutral-50 p-4"><summary className="min-h-6 cursor-pointer font-semibold">Add-ons: warranty, GAP, alarm</summary>
                <div className="mt-3 grid gap-3">
                  {addOns.map((a, i) => <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_110px_110px_auto] sm:items-end">
                    {(['name', 'price', 'cost'] as const).map((k) => <div key={k} className={k === 'name' ? 'col-span-2 sm:col-span-1' : ''}><FieldInput field={{ name: k, label: { name: 'Name', price: 'Price', cost: 'Your cost' }[k], required: k !== 'cost', type: k === 'name' ? 'text' : 'money' }} value={a[k]} onChange={(v) => setAddOns(addOns.map((x, j) => (j === i ? { ...x, [k]: v } : x)))} /></div>)}
                    <Btn tone="plain" onClick={() => setAddOns(addOns.filter((_, j) => j !== i))}>Remove</Btn></div>)}
                  <div><Btn tone="plain" onClick={() => setAddOns([...addOns, { name: '', price: '', cost: '' }])}>Add an item</Btn></div>
                </div>
              </details>
            </div>
            <div className="h-fit rounded-xl border border-border bg-background p-4 lg:sticky lg:top-20">
              <h3 className="font-semibold">The numbers</h3>
              <Line label="Price and add-ons" value={usd(deal.salePrice + t.addOnTotal)} /><Line label="Fees" value={usd(deal.docFee + deal.titleFees)} /><Line label={`Tax on ${usd(t.taxable)}`} value={usd(t.taxAmount)} />
              <Line label="Total" value={usd(t.total)} strong /><Line label="Trade-in credit" value={usd(t.tradeEquity)} /><Line label="Down payment" value={usd(deal.downPayment)} />
              <Line label={financed ? 'Left to finance' : 'Balance due'} value={usd(t.balance)} strong />
              {financed ? <Line label={`Payment, ${nice(frequency)}`} value={payment ? usd(payment) : 'Add rate and payments'} strong /> : null}
              {car ? <><Line label="Your cost in this car" value={car.cost == null ? 'Purchase price missing' : usd(car.totalCost)} /><Line label="Your profit" value={<span className={profit < 0 ? 'text-red-700' : 'text-green-800'}>{usd(profit)}</span>} strong /></> : null}
              <Btn type="submit" disabled={busy} className="mt-4 w-full">{busy ? 'Saving…' : 'Save deal'}</Btn>
            </div>
          </form>
        )}
      </AddBox>

      <h2 className="mt-2 text-lg font-semibold">Open deals ({open.length})</h2>
      {open.length ? open.map((s) => (
        <Item key={s.id} title={`${s.customer}: ${s.vehicle}`} sub={`Written ${day(s.createdAt)}`} right={usd(s.total)} chips={<Chip tone="gold">{TYPES[s.saleType] ?? s.saleType}</Chip>}>
          {detail(s)}
          <div className="mt-4 grid gap-3">
            <div className="max-w-xs"><FieldInput field={{ name: 'saleDate', label: 'Sale date', type: 'date', required: true }} value={saleDates[s.id] ?? data.today} onChange={(v) => setSaleDates({ ...saleDates, [s.id]: v })} /></div>
            <div className="flex flex-wrap gap-2"><Btn disabled={busy} onClick={() => act('complete-sale', { id: s.id, saleDate: saleDates[s.id] ?? data.today })}>Finish sale</Btn><LinkBtn blank href={`/api/dms/print?type=deal&id=${s.id}`}>Print deal</LinkBtn><ConfirmBtn busy={busy} label="Cancel deal" question="Cancel this deal? The car stays in stock." onYes={() => act('cancel-sale', { id: s.id })} /></div>
          </div>
        </Item>
      )) : <Empty>No open deals.</Empty>}

      <h2 className="mt-2 text-lg font-semibold">Sold ({done.length})</h2>
      {done.length ? done.map((s) => (
        <Item key={s.id} title={`${s.vehicle} to ${s.customer}`} sub={day(s.saleDate)} right={usd(s.total)} chips={<><Chip>{TYPES[s.saleType] ?? s.saleType}</Chip><Chip tone={s.profit < 0 ? 'bad' : 'good'}>Profit {usd(s.profit)}</Chip></>}>
          {detail(s)}
          <div className="mt-4 flex flex-wrap gap-2"><LinkBtn blank href={`/api/dms/print?type=deal&id=${s.id}`}>Print deal</LinkBtn><ConfirmBtn busy={busy} label="Undo sale" question="Undo this sale and put the car back in stock?" onYes={() => act('cancel-sale', { id: s.id })} /></div>
        </Item>
      )) : <Empty>Finished sales show here.</Empty>}
    </>
  );
}
