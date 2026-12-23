'use client';

import { useMemo, useState } from 'react';
import type { PanelProps } from '@/components/dms/dms-app';
import { EXPENSE_CATEGORIES, LEDGER_EXPENSES, LEDGER_INCOME, PAYMENT_METHODS, REPAIR_STATUSES, STAGES, TITLE_STATUSES } from '@/lib/dms/constants';
import { AddBox, Btn, Chip, ConfirmBtn, Empty, Item, Line, LinkBtn, Panel, QuickForm, Stat, Stats, day, inputClass, nice, usd, type Field } from '@/components/dms/ui';

const options = (list: readonly string[]): Array<[string, string]> => list.map((v) => [v, nice(v)]);
const sum = <T,>(list: T[], pick: (x: T) => number) => list.reduce((t, x) => t + pick(x), 0);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function Contact({ phone, email }: { phone?: string | null; email?: string | null }) {
  if (!phone && !email) return null;
  const digits = phone?.replace(/[^\d+]/g, '');
  return <div className="flex flex-wrap gap-2">{digits ? <><LinkBtn href={`tel:${digits}`}>Call</LinkBtn><LinkBtn href={`sms:${digits}`}>Text</LinkBtn></> : null}{email ? <LinkBtn href={`mailto:${email}`}>Email</LinkBtn> : null}</div>;
}
function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
}
const matches = (q: string, ...parts: Array<string | null | undefined>) => parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());

export function Today({ data, act, busy, go }: PanelProps) {
  const stock = data.vehicles.filter((v) => v.inStock);
  const month = data.profitAndLoss.find((m) => m.month === data.today.slice(0, 7));
  const late = data.loans.filter((l) => l.pastDue > 0).sort((a, b) => b.daysLate - a.daysLate);
  const due = data.tasks.filter((t) => !t.dueAt || t.dueAt <= data.today);
  const old = stock.filter((v) => v.days >= 60);
  const titles = stock.filter((v) => v.titleStatus === 'NOT_RECEIVED' || v.titleStatus === 'PROBLEM');
  const low = data.parts.filter((p) => p.quantity <= p.reorderAt);
  const nothing = !late.length && !due.length && !old.length && !titles.length && !low.length;
  return (
    <>
      <Stats>
        <Stat label="Cars in stock" value={stock.length} note={`${usd(sum(stock, (v) => v.totalCost))} invested`} />
        <Stat label="Sold this month" value={month?.carsSold ?? 0} note={`${count(data.sales.filter((s) => s.status === 'PENDING').length, 'deal')} open`} />
        <Stat label="Net profit this month" value={usd(month?.net ?? 0)} alert={(month?.net ?? 0) < 0} />
        <Stat label="Loan payments late" value={usd(sum(late, (l) => l.pastDue))} note={count(late.length, 'customer')} alert={late.length > 0} />
      </Stats>
      {!data.vehicles.length ? (
        <Panel title="Start here" note="Your DMS is empty. Do these in order.">
          <div className="flex flex-wrap gap-2"><Btn onClick={() => go('inventory')}>1. Add a car</Btn><Btn tone="plain" onClick={() => go('customers')}>2. Add a customer</Btn><Btn tone="plain" onClick={() => go('deals')}>3. Write a deal</Btn></div>
        </Panel>
      ) : (
        <Panel title="Needs your attention">
          <div className="grid gap-2">
            {nothing ? <Empty>Nothing is waiting on you.</Empty> : null}
            {late.map((l) => <Item key={l.id} title={`${l.customer} is ${count(l.daysLate, 'day')} late`} sub={l.vehicle} right={<span className="text-red-700">{usd(l.pastDue)}</span>}><div className="flex flex-wrap gap-2"><Contact phone={l.phone} /><Btn onClick={() => go('loans')}>Take a payment</Btn></div></Item>)}
            {due.map((t) => <Item key={t.id} title={t.title} sub={[t.customer, `Due ${day(t.dueAt)}`].filter(Boolean).join(', ')} chips={t.dueAt && t.dueAt < data.today ? <Chip tone="bad">Overdue</Chip> : undefined}><div className="flex flex-wrap gap-2"><Contact phone={t.phone} /><Btn disabled={busy} onClick={() => act('finish-task', { id: t.id })}>Mark done</Btn></div></Item>)}
            {titles.length ? <Item title={`${count(titles.length, 'car')} with no title in hand`}><p className="mb-3 text-sm">{titles.map((v) => v.name).join(', ')}</p><Btn onClick={() => go('inventory')}>Open inventory</Btn></Item> : null}
            {old.length ? <Item title={`${count(old.length, 'car')} over 60 days in stock`}><p className="mb-3 text-sm">{old.map((v) => `${v.name} (${v.days} days)`).join(', ')}</p><Btn onClick={() => go('inventory')}>Review prices</Btn></Item> : null}
            {low.length ? <Item title={`${count(low.length, 'part')} to reorder`}><p className="text-sm">{low.map((p) => `${p.name} (${p.quantity} left)`).join(', ')}</p></Item> : null}
          </div>
        </Panel>
      )}
      <AddBox label="Add a follow-up"><QuickForm act={act} busy={busy} action="add-task" button="Save follow-up" fields={[{ name: 'title', label: 'What to do', required: true }, { name: 'dueAt', label: 'When', type: 'date', required: true, value: data.today }, { name: 'customerId', label: 'Customer', type: 'select', options: data.customers.map((c) => [c.id, c.name]) }]} /></AddBox>
    </>
  );
}

const carFields = (today: string, v?: PanelProps['data']['vehicles'][number]): Field[] => [
  ...(v ? [] : [{ name: 'vin', label: 'VIN', required: true } as Field]),
  { name: 'year', label: 'Year', type: 'number', value: v?.year }, { name: 'make', label: 'Make', value: v?.make }, { name: 'model', label: 'Model', value: v?.model }, { name: 'trim', label: 'Trim', value: v?.trim },
  { name: 'mileage', label: 'Miles', type: 'number', value: v?.mileage }, { name: 'color', label: 'Color', value: v?.color }, { name: 'stockNumber', label: 'Stock number', value: v?.stockNumber },
  { name: 'acquisitionCost', label: 'What you paid', type: 'money', value: v?.cost, required: !v }, { name: 'purchasedAt', label: 'Date bought', type: 'date', value: v ? v.purchasedAt : today }, { name: 'acquisitionSource', label: 'Bought from', value: v?.source },
  { name: 'askingPrice', label: 'Asking price', type: 'money', value: v?.askingPrice }, { name: 'titleStatus', label: 'Title', type: 'select', required: true, value: v?.titleStatus ?? 'NOT_RECEIVED', options: options(TITLE_STATUSES) },
  ...(v ? [{ name: 'inventoryStage', label: 'Stage', type: 'select', required: true, value: v.stage, options: options(STAGES) } as Field] : [])
];

export function Inventory({ data, act, busy }: PanelProps) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const stock = data.vehicles.filter((v) => v.inStock), looking = data.vehicles.filter((v) => !v.inStock && v.status !== 'SOLD' && v.status !== 'PASSED');
  const shown = stock.filter((v) => matches(query, v.name, v.vin, v.stockNumber, v.color));
  const ad = (v: (typeof stock)[number]) => [`${v.name}${v.trim ? ` ${v.trim}` : ''}`, v.askingPrice ? `Price: ${usd(v.askingPrice)}` : '', v.mileage ? `Miles: ${v.mileage.toLocaleString('en-US')}` : '', v.color ? `Color: ${v.color}` : '', v.vin ? `VIN: ${v.vin}` : '', v.stockNumber ? `Stock: ${v.stockNumber}` : '', '', `${data.dealer}. Message us to see it.`].filter((x, i, a) => x || i === a.length - 2).join('\n');
  async function copy(v: (typeof stock)[number]) {
    try { await navigator.clipboard.writeText(ad(v)); setCopied(v.id); } catch { setCopied(`fail-${v.id}`); }
  }
  return (
    <>
      <Stats><Stat label="In stock" value={stock.length} /><Stat label="Money in cars" value={usd(sum(stock, (v) => v.totalCost))} /><Stat label="Total asking" value={usd(sum(stock, (v) => v.askingPrice ?? 0))} /><Stat label="Average days" value={stock.length ? Math.round(sum(stock, (v) => v.days) / stock.length) : 0} /></Stats>
      <AddBox label="Add a car you bought" open={!data.vehicles.length}><QuickForm act={act} busy={busy} action="add-vehicle" button="Add car" fields={carFields(data.today)} /></AddBox>
      {stock.length ? <Search value={query} onChange={setQuery} label="Search name, VIN or stock number" /> : null}
      {shown.map((v) => (
        <Item key={v.id} title={v.name} sub={[v.stockNumber ? `#${v.stockNumber}` : null, v.mileage ? `${v.mileage.toLocaleString('en-US')} miles` : null, v.vin].filter(Boolean).join(' · ')} right={v.askingPrice ? usd(v.askingPrice) : 'No price'}
          chips={<><Chip tone="gold">{nice(v.stage)}</Chip><Chip tone={v.days >= 60 ? 'bad' : 'plain'}>{count(v.days, 'day')}</Chip><Chip tone={v.titleStatus === 'IN_HAND' || v.titleStatus === 'TRANSFERRED' ? 'good' : 'bad'}>Title: {nice(v.titleStatus).toLowerCase()}</Chip></>}>
          <Line label="You paid" value={usd(v.cost)} />
          {v.expenses.map((e) => <div key={e.id} className="flex items-center justify-between gap-2 text-sm"><span className="text-neutral-600">{e.category}{e.vendor ? `, ${e.vendor}` : ''}, {day(e.spentAt)}</span><span className="flex items-center gap-1 tabular-nums">{usd(e.amount)}{e.locked ? null : <button type="button" disabled={busy} aria-label={`Remove ${e.category} ${usd(e.amount)}`} className="min-h-11 min-w-11 text-red-700" onClick={() => act('delete-expense', { id: e.id })}>✕</button>}</span></div>)}
          <Line label="Total cost" value={usd(v.totalCost)} strong />
          {v.askingPrice ? <Line label="Profit at asking price" value={usd(v.askingPrice - v.totalCost)} /> : null}
          <div className="mt-4 grid gap-3">
            <AddBox label="Add a cost"><QuickForm act={act} busy={busy} action="add-expense" extra={{ vehicleId: v.id }} button="Save cost" fields={[{ name: 'category', label: 'What for', type: 'select', required: true, options: EXPENSE_CATEGORIES }, { name: 'amount', label: 'Amount', type: 'money', required: true }, { name: 'vendor', label: 'Paid to' }, { name: 'spentAt', label: 'Date', type: 'date', required: true, value: data.today }]} /></AddBox>
            <AddBox label="Edit car"><QuickForm key={JSON.stringify([v.askingPrice, v.stage, v.titleStatus, v.cost, v.mileage, v.year, v.make, v.model, v.trim, v.color, v.stockNumber, v.source, v.purchasedAt])} act={act} busy={busy} action="update-vehicle" extra={{ id: v.id }} button="Save changes" fields={carFields(data.today, v)} /></AddBox>
            <div className="flex flex-wrap items-center gap-2"><Btn tone="plain" onClick={() => copy(v)}>{copied === v.id ? 'Copied' : 'Copy ad for Marketplace'}</Btn>{v.listingUrl ? <LinkBtn blank href={v.listingUrl}>Auction page</LinkBtn> : null}</div>
            {copied === `fail-${v.id}` ? <textarea readOnly className={inputClass} rows={7} value={ad(v)} /> : null}
          </div>
        </Item>
      ))}
      {stock.length && !shown.length ? <Empty>No car matches that search.</Empty> : null}
      {looking.length ? <Panel title="Cars you are looking at" note="Added on the Buying screen. Move one here once you own it."><div className="grid gap-2">{looking.map((v) => <Item key={v.id} title={v.name} sub={v.vin ?? v.listingUrl ?? undefined}><QuickForm act={act} busy={busy} action="buy-vehicle" extra={{ id: v.id }} button="I bought it" fields={[{ name: 'acquisitionCost', label: 'What you paid', type: 'money', required: true }, { name: 'purchasedAt', label: 'Date bought', type: 'date', required: true, value: data.today }]} /></Item>)}</div></Panel> : null}
    </>
  );
}

export function Customers({ data, act, busy }: PanelProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const shown = data.customers.filter((c) => (!status || c.lead?.status === status) && matches(query, c.name, c.phone, c.email));
  const LEADS = ['NEW', 'CONTACTED', 'QUALIFIED', 'NEGOTIATING', 'WON', 'LOST'];
  const shownCars = data.vehicles.filter((v) => v.inStock);
  return (
    <>
      <AddBox label="Add a customer" open={!data.customers.length}><QuickForm act={act} busy={busy} action="add-customer" button="Add customer" fields={[{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'source', label: 'How they found you', type: 'select', options: ['Walk-in', 'Facebook Marketplace', 'Phone call', 'Referral', 'Website', 'Repeat customer', 'Other'] }, { name: 'vehicleId', label: 'Car they want', type: 'select', options: shownCars.map((v) => [v.id, v.name]) }, { name: 'notes', label: 'Notes', type: 'area' }]} /></AddBox>
      {data.customers.length ? <div className="grid gap-2 sm:grid-cols-[1fr_200px]"><Search value={query} onChange={setQuery} label="Search name, phone or email" /><select aria-label="Show customers" className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Everyone</option>{LEADS.map((s) => <option key={s} value={s}>{nice(s)}</option>)}</select></div> : null}
      {shown.map((c) => {
        const bought = data.sales.filter((s) => s.customerId === c.id && s.status === 'COMPLETED');
        return (
          <Item key={c.id} title={c.name} sub={[c.phone, c.lead?.vehicle ? `Wants ${c.lead.vehicle}` : null].filter(Boolean).join(' · ')} chips={<>{c.lead ? <Chip tone={c.lead.status === 'WON' ? 'good' : c.lead.status === 'LOST' ? 'plain' : 'gold'}>{nice(c.lead.status)}</Chip> : null}{c.lead?.source ? <Chip>{c.lead.source}</Chip> : null}</>}>
            <div className="grid gap-3">
              <Contact phone={c.phone} email={c.email} />
              {c.notes ? <p className="whitespace-pre-wrap text-sm">{c.notes}</p> : null}
              {bought.map((s) => <Line key={s.id} label={`Bought ${s.vehicle}, ${day(s.saleDate)}`} value={usd(s.total)} />)}
              {c.lead ? <label className="block max-w-xs text-sm font-medium">Where they are<select className={`${inputClass} mt-1`} disabled={busy} value={c.lead.status} onChange={(e) => act('update-lead', { id: c.lead!.id, status: e.target.value })}>{LEADS.map((s) => <option key={s} value={s}>{nice(s)}</option>)}</select></label> : null}
              <AddBox label="Set a follow-up"><QuickForm act={act} busy={busy} action="add-task" extra={{ customerId: c.id }} button="Save follow-up" fields={[{ name: 'title', label: 'What to do', required: true, value: `Call ${c.name}` }, { name: 'dueAt', label: 'When', type: 'date', required: true, value: data.today }]} /></AddBox>
            </div>
          </Item>
        );
      })}
      {data.customers.length && !shown.length ? <Empty>No customer matches.</Empty> : null}
    </>
  );
}

export function Loans({ data, act, busy, go }: PanelProps) {
  const active = data.loans.filter((l) => l.status === 'ACTIVE').sort((a, b) => b.daysLate - a.daysLate), closed = data.loans.filter((l) => l.status !== 'ACTIVE');
  const card = (l: (typeof data.loans)[number]) => (
    <Item key={l.id} title={l.customer} sub={l.vehicle} right={usd(l.balance)} chips={l.status !== 'ACTIVE' ? <Chip tone="good">Paid off</Chip> : l.pastDue > 0 ? <Chip tone="bad">{usd(l.pastDue)} late, {count(l.daysLate, 'day')}</Chip> : <Chip tone="good">Next due {day(l.nextDueAt)}</Chip>}>
      <Line label="Financed" value={`${usd(l.principal)} at ${l.apr}%`} /><Line label={`${l.paymentCount} payments, ${nice(l.frequency).toLowerCase()}`} value={usd(l.paymentAmount)} /><Line label="Paid so far" value={usd(l.paid)} /><Line label="Payoff today" value={usd(l.payoff)} strong />
      <div className="mt-4 grid gap-3">
        <div className="flex flex-wrap gap-2"><Contact phone={l.phone} /><LinkBtn blank href={`/api/dms/print?type=schedule&id=${l.id}`}>Print schedule</LinkBtn></div>
        {l.status === 'ACTIVE' ? <AddBox label="Take a payment"><QuickForm key={l.payments.length} act={act} busy={busy} action="take-payment" extra={{ loanId: l.id }} button="Save payment" fields={[{ name: 'amount', label: 'Amount', type: 'money', required: true, value: Math.min(l.paymentAmount, l.payoff) }, { name: 'method', label: 'Paid by', type: 'select', required: true, value: 'Cash', options: PAYMENT_METHODS }, { name: 'paidAt', label: 'Date', type: 'date', required: true, value: data.today }]} /></AddBox> : null}
        {l.payments.length ? <div><h3 className="text-sm font-semibold">Payments</h3>{l.payments.map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border py-1 text-sm"><span>{day(p.paidAt)}, {p.method}</span><span className="flex items-center gap-3 tabular-nums">{usd(p.amount)}<a className="inline-flex min-h-11 items-center font-semibold text-primary underline" target="_blank" rel="noreferrer" href={`/api/dms/print?type=receipt&id=${p.id}`}>Receipt</a></span></div>)}<div className="mt-3"><ConfirmBtn busy={busy} label="Undo last payment" question={`Remove the last payment of ${usd(l.payments[0].amount)}?`} onYes={() => act('undo-payment', { loanId: l.id })} /></div></div> : null}
      </div>
    </Item>
  );
  return (
    <>
      <Stats><Stat label="Customers paying you" value={active.length} /><Stat label="They owe you" value={usd(sum(active, (l) => l.balance))} /><Stat label="Late now" value={usd(sum(active, (l) => l.pastDue))} alert={active.some((l) => l.pastDue > 0)} /><Stat label="Interest earned" value={usd(sum(data.loans, (l) => sum(l.payments, (p) => p.interest)))} /></Stats>
      {active.length ? active.map(card) : <Panel title="Buy here, pay here"><Empty>Loans you carry yourself show here. Write a deal and choose “You finance it”.</Empty><div className="mt-3"><Btn onClick={() => go('deals')}>Write a deal</Btn></div></Panel>}
      {closed.length ? <><h2 className="mt-2 text-lg font-semibold">Paid off</h2>{closed.map(card)}</> : null}
    </>
  );
}

export function Service({ data, act, busy }: PanelProps) {
  const open = data.repairOrders.filter((o) => o.status !== 'CLOSED'), closed = data.repairOrders.filter((o) => o.status === 'CLOSED');
  const card = (o: (typeof data.repairOrders)[number]) => (
    <Item key={o.id} title={`No. ${o.number}: ${o.vehicle}`} sub={o.internal ? 'Your own car' : o.customer ?? ''} right={usd(o.internal ? o.cost : o.total)} chips={<Chip tone={o.status === 'CLOSED' ? 'good' : 'gold'}>{nice(o.status)}</Chip>}>
      <p className="whitespace-pre-wrap text-sm">{o.complaint}</p>
      {o.promisedAt ? <Line label="Promised" value={day(o.promisedAt)} /> : null}
      {o.lines.map((l) => <div key={l.id} className="flex items-center justify-between gap-2 text-sm"><span>{l.description} <span className="text-neutral-600">({nice(l.kind).toLowerCase()}, {l.quantity} × {usd(l.unitPrice)})</span></span><span className="flex items-center tabular-nums">{usd(l.quantity * l.unitPrice)}{o.status === 'CLOSED' ? null : <button type="button" disabled={busy} aria-label={`Remove ${l.description}`} className="min-h-11 min-w-11 text-red-700" onClick={() => act('remove-repair-line', { repairOrderId: o.id, lineId: l.id })}>✕</button>}</span></div>)}
      {o.internal ? <Line label="Cost added to this car" value={usd(o.cost)} strong /> : <><Line label="Tax on parts" value={usd(o.tax)} /><Line label="Customer pays" value={usd(o.total)} strong /><Line label="Your profit" value={usd(o.subtotal - o.cost)} /></>}
      <div className="mt-4 grid gap-3">
        {o.status !== 'CLOSED' ? <>
          <AddBox label="Add labor or a part"><QuickForm act={act} busy={busy} action="add-repair-line" extra={{ repairOrderId: o.id }} button="Add line" fields={[{ name: 'kind', label: 'Type', type: 'select', required: true, value: 'LABOR', options: [['LABOR', 'Labor'], ['PART', 'Part'], ['SUBLET', 'Outside shop']] }, { name: 'partId', label: 'From your parts stock', type: 'select', blank: 'Not from stock', options: data.parts.map((p) => [p.id, `${p.name} (${p.quantity})`]) }, { name: 'description', label: 'Description' }, { name: 'quantity', label: 'Quantity or hours', type: 'money', required: true, value: 1 }, { name: 'unitPrice', label: 'Price each', type: 'money' }, { name: 'unitCost', label: 'Your cost each', type: 'money' }]} /></AddBox>
          <label className="block max-w-xs text-sm font-medium">Status<select className={`${inputClass} mt-1`} disabled={busy} value={o.status} onChange={(e) => act('set-repair-status', { id: o.id, status: e.target.value })}>{REPAIR_STATUSES.map((s) => <option key={s} value={s}>{nice(s)}</option>)}</select></label></> : null}
        <div className="flex flex-wrap gap-2">{o.status !== 'CLOSED' ? <Btn disabled={busy} onClick={() => act('close-repair-order', { id: o.id, closedAt: data.today })}>{o.internal ? 'Close and add to car cost' : 'Close as paid'}</Btn> : null}<LinkBtn blank href={`/api/dms/print?type=repair-order&id=${o.id}`}>Print</LinkBtn><Contact phone={o.phone} /></div>
      </div>
    </Item>
  );
  return (
    <>
      <AddBox label="Open a repair order" open={!data.repairOrders.length}><QuickForm act={act} busy={busy} action="open-repair-order" button="Open repair order" fields={[{ name: 'customerId', label: 'Customer', type: 'select', blank: 'None, it is my own car', options: data.customers.map((c) => [c.id, c.name]) }, { name: 'vehicleId', label: 'Car from your records', type: 'select', blank: 'Not in my records', options: data.vehicles.map((v) => [v.id, v.name]) }, { name: 'vehicleLabel', label: 'Or type the car' }, { name: 'promisedAt', label: 'Promised date', type: 'date' }, { name: 'taxRate', label: 'Tax % on parts', type: 'money', hint: 'Customer jobs only' }, { name: 'complaint', label: 'What needs fixing', type: 'area', required: true }]} /></AddBox>
      <h2 className="mt-2 text-lg font-semibold">In the shop ({open.length})</h2>{open.length ? open.map(card) : <Empty>No open repair orders.</Empty>}
      {closed.length ? <><h2 className="mt-2 text-lg font-semibold">Closed</h2>{closed.map(card)}</> : null}
    </>
  );
}

export function Parts({ data, act, busy }: PanelProps) {
  return (
    <>
      <Stats><Stat label="Different parts" value={data.parts.length} /><Stat label="Value at cost" value={usd(sum(data.parts, (p) => p.quantity * p.unitCost))} /><Stat label="To reorder" value={data.parts.filter((p) => p.quantity <= p.reorderAt).length} /></Stats>
      <AddBox label="Add a part" open={!data.parts.length}><QuickForm act={act} busy={busy} action="add-part" button="Add part" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'partNumber', label: 'Part number', required: true }, { name: 'quantity', label: 'How many you have', type: 'number', required: true }, { name: 'reorderAt', label: 'Remind me at', type: 'number' }, { name: 'unitCost', label: 'Your cost each', type: 'money' }, { name: 'unitPrice', label: 'Price each', type: 'money' }]} /></AddBox>
      {data.parts.map((p) => <Item key={p.id} title={p.name} sub={p.partNumber} right={`${p.quantity} left`} chips={p.quantity <= p.reorderAt ? <Chip tone="bad">Reorder</Chip> : undefined}><Line label="Your cost" value={usd(p.unitCost)} /><Line label="Price" value={usd(p.unitPrice)} /><div className="mt-3 max-w-xs"><QuickForm key={p.quantity} columns={1} act={act} busy={busy} action="set-part-count" extra={{ id: p.id }} button="Save count" fields={[{ name: 'quantity', label: 'Correct count', type: 'number', required: true, value: p.quantity }]} /></div></Item>)}
    </>
  );
}

export function Accounting({ data, act, busy }: PanelProps) {
  const [key, setKey] = useState(data.today.slice(0, 7));
  const m = data.profitAndLoss.find((x) => x.month === key) ?? data.profitAndLoss[0];
  const entries = useMemo(() => data.ledger.filter((e) => e.occurredAt.startsWith(m.month)), [data.ledger, m.month]);
  return (
    <>
      <Panel title="Profit and loss" note="Cars count when the sale is finished. Money spent on cars still in stock is not subtracted yet.">
        <label className="mb-3 block max-w-xs text-sm font-medium">Month<select className={`${inputClass} mt-1`} value={m.month} onChange={(e) => setKey(e.target.value)}>{data.profitAndLoss.map((x) => <option key={x.month} value={x.month}>{monthName(x.month)}</option>)}</select></label>
        <Line label={`Car sales (${m.carsSold})`} value={usd(m.carSales)} /><Line label="Cost of those cars" value={`-${usd(m.carCosts)}`} /><Line label="Service sales" value={usd(m.service)} /><Line label="Service costs" value={`-${usd(m.serviceCosts)}`} /><Line label="Loan interest received" value={usd(m.interest)} /><Line label="Other income" value={usd(m.otherIncome)} /><Line label="Overhead" value={`-${usd(m.overhead)}`} />
        <Line label="Net profit" value={<span className={m.net < 0 ? 'text-red-700' : 'text-green-800'}>{usd(m.net)}</span>} strong />
        {m.missingCost ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900">{m.missingCost} sold {m.missingCost === 1 ? 'car has' : 'cars have'} no purchase price saved, so this profit is too high.</p> : null}
        <div className="mt-4 rounded-xl bg-neutral-50 p-4"><h3 className="text-sm font-semibold">Collected for others, not your profit</h3><Line label="Sales tax" value={usd(m.salesTax)} /><Line label="Title and state fees" value={usd(m.titleFees)} /></div>
      </Panel>
      <AddBox label="Add an overhead cost"><QuickForm act={act} busy={busy} action="add-ledger-entry" extra={{ kind: 'EXPENSE' }} button="Save cost" fields={[{ name: 'category', label: 'What for', type: 'select', required: true, options: LEDGER_EXPENSES }, { name: 'amount', label: 'Amount', type: 'money', required: true }, { name: 'occurredAt', label: 'Date', type: 'date', required: true, value: data.today }, { name: 'description', label: 'Note' }]} /></AddBox>
      <AddBox label="Add other income"><QuickForm act={act} busy={busy} action="add-ledger-entry" extra={{ kind: 'INCOME' }} button="Save income" fields={[{ name: 'category', label: 'What for', type: 'select', required: true, options: LEDGER_INCOME }, { name: 'amount', label: 'Amount', type: 'money', required: true }, { name: 'occurredAt', label: 'Date', type: 'date', required: true, value: data.today }, { name: 'description', label: 'Note' }]} /></AddBox>
      <Panel title={`Entries in ${monthName(m.month)}`}>{entries.length ? entries.map((e) => <div key={e.id} className="flex items-center justify-between gap-2 border-b border-border text-sm"><span>{day(e.occurredAt)}, {e.category}{e.description ? `: ${e.description}` : ''}</span><span className="flex items-center tabular-nums">{e.kind === 'INCOME' ? '' : '-'}{usd(e.amount)}<button type="button" disabled={busy} aria-label={`Remove ${e.category} ${usd(e.amount)}`} className="min-h-11 min-w-11 text-red-700" onClick={() => act('delete-ledger-entry', { id: e.id })}>✕</button></span></div>) : <Empty>No overhead or other income this month.</Empty>}</Panel>
    </>
  );
}

export function Reports({ data }: PanelProps) {
  const sold = data.sales.filter((s) => s.status === 'COMPLETED');
  const files: Array<[string, string, string]> = [['inventory', 'Inventory', 'Cars in stock with cost, price and days'], ['sales', 'Sales and sales tax', 'Every finished sale with tax and profit'], ['loans', 'Loans', 'Balances, payoffs and late amounts'], ['payments', 'Loan payments', 'Every payment taken'], ['expenses', 'All costs and income', 'Car costs and overhead'], ['profit-and-loss', 'Profit and loss', 'One row per month'], ['customers', 'Customers', 'Names, phones and lead status']];
  return (
    <>
      <Stats><Stat label="Cars sold" value={sold.length} /><Stat label="Average profit" value={sold.length ? usd(Math.round(sum(sold, (s) => s.profit) / sold.length)) : '$0'} /><Stat label="Total profit on cars" value={usd(sum(sold, (s) => s.profit))} /><Stat label="Best month" value={data.profitAndLoss.length ? monthName([...data.profitAndLoss].sort((a, b) => b.net - a.net)[0].month).split(' ')[0] : 'None'} /></Stats>
      <Panel title="Download" note="Each one opens in Excel or Google Sheets. Good for your accountant."><div className="grid gap-2">{files.map(([id, title, note]) => <a key={id} href={`/api/dms/export?report=${id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border p-3"><span><span className="block font-semibold">{title}</span><span className="block text-sm text-neutral-600">{note}</span></span><span className="text-sm font-semibold text-primary">Download</span></a>)}</div></Panel>
    </>
  );
}
