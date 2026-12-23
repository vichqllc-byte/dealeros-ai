'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, carName, day, toNumber, usd, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Field, Loading, MoneyInput, PageHead, Tag, TextInput } from '@/components/app/ui';

const STATUS: Record<string, { label: string; tone: 'go' | 'gold' | 'plain' }> = { PENDING: { label: 'In progress', tone: 'gold' }, COMPLETED: { label: 'Sold', tone: 'go' }, CANCELLED: { label: 'Cancelled', tone: 'plain' } };
const DOCS: Record<string, string> = { PURCHASE_AGREEMENT: 'Purchase agreement', BUYER_DISCLOSURE: 'Buyer disclosure', DELIVERY_CHECKLIST: 'Delivery checklist' };

export function Sales() {
  const { data, error, reload } = useApi<any[]>('/api/sales');
  if (!data) return <Loading error={error} retry={reload} />;
  return (
    <>
      <PageHead title="Sales" />
      {data.length === 0 ? <Empty title="No sales yet">Open a car you own and choose Start sale. <Link className="link" href="/dealer/inventory">Go to inventory</Link></Empty> : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">{data.map((s) => <li key={s.id}><Link href={`/dealer/sales/${s.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 p-4 hover:bg-gold-wash sm:grid-cols-[minmax(0,1fr)_110px_110px]"><span className="min-w-0"><span className="block truncate font-semibold">{carName(s.vehicle)}</span><span className="text-sm text-mute">{s.customer.firstName} {s.customer.lastName}, {day(s.saleDate ?? s.createdAt)}</span></span><span className="num text-right font-semibold">{usd(s.salePrice)}</span><span className="sm:justify-self-end"><Tag tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Tag></span></Link></li>)}</ul>
      )}
    </>
  );
}

export function SalePage({ id }: { id: string }) {
  const { data: sale, error, reload } = useApi(`/api/sales/${id}`);
  const status = useAction();
  const check = useAction();
  const trade = useAction();
  const loan = useAction();
  const docs = useAction();
  const [tradeForm, setTradeForm] = useState({ vin: '', mileage: '', appraisedValue: '', payoffAmount: '' });
  const [loanForm, setLoanForm] = useState({ lenderName: '', principal: '', apr: '', termMonths: '' });
  const [signer, setSigner] = useState<Record<string, string>>({});
  const financing = useApi<any[]>(`/api/sales/${id}/financing`);
  if (!sale) return <Loading error={error} retry={reload} />;

  const checklist: Array<{ id: string; label: string; completed: boolean }> = sale.deliveryChecklist ?? [];
  const left = checklist.filter((i) => !i.completed).length;
  const open = sale.status === 'PENDING';
  const setStatus = (next: string) => status.run(async () => { await api(`/api/sales/${id}`, 'PATCH', { status: next }); await reload(); });
  const tradeCredit = sale.tradeIns.reduce((sum: number, t: any) => sum + Number(t.appraisedValue) - Number(t.payoffAmount ?? 0), 0);

  return (
    <>
      <p className="mb-2"><Link className="link" href="/dealer/sales">Sales</Link></p>
      <PageHead title={carName(sale.vehicle)} note={`${sale.customer.firstName} ${sale.customer.lastName}, ${usd(sale.salePrice)}${tradeCredit ? `, ${usd(sale.salePrice - tradeCredit)} after trade-in` : ''}`}>
        {open ? <><button className="btn btn-gold" disabled={status.busy} onClick={() => { if (left === 0 || window.confirm(`${left} item${left === 1 ? ' is' : 's are'} still open on the checklist. Mark it sold anyway?`)) void setStatus('COMPLETED'); }}>Mark as sold</button><button className="btn btn-stop" disabled={status.busy} onClick={() => { if (window.confirm('Cancel this sale? The car stays in your inventory.')) void setStatus('CANCELLED'); }}>Cancel sale</button></> : <Tag tone={STATUS[sale.status].tone}>{STATUS[sale.status].label}</Tag>}
      </PageHead>
      <ErrorNote>{status.error}</ErrorNote>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-2">
        <section className="panel">
          <h2>Before the keys leave <span className="font-medium text-mute">{checklist.length - left} of {checklist.length} done</span></h2>
          <ul className="mt-2">{checklist.map((item) => <li key={item.id}><label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 shrink-0 accent-[#7d5a08]" checked={item.completed} disabled={check.busy || sale.status === 'CANCELLED'} onChange={(e) => check.run(async () => { await api(`/api/sales/${id}/checklist`, 'PATCH', { itemId: item.id, completed: e.target.checked }); await reload(); })} /><span className={item.completed ? 'text-mute line-through' : ''}>{item.label}</span></label></li>)}</ul>
          <ErrorNote>{check.error}</ErrorNote>
        </section>

        <div className="grid gap-6">
          <section className="panel">
            <h2>Paperwork</h2>
            <p className="mt-1 text-sm text-mute">These are your working copies. They do not replace the Texas title application (Form 130-U), the FTC Buyers Guide, or forms your attorney gave you.</p>
            <div className="mt-3 flex flex-wrap gap-2">{Object.entries(DOCS).filter(([type]) => !sale.documents.some((d: any) => d.type === type)).map(([type, label]) => <button key={type} className="btn btn-line" disabled={docs.busy} onClick={() => docs.run(async () => { await api(`/api/sales/${id}/documents`, 'POST', { type }); await reload(); })}>Make {label.toLowerCase()}</button>)}</div>
            <ul className="mt-3 grid gap-3">{sale.documents.map((d: any) => <li key={d.id} className="border-t border-line pt-3"><div className="flex items-center justify-between gap-3"><a className="link" href={`/api/sales/${id}/documents/${d.id}/pdf`}>{DOCS[d.type] ?? 'Document'} (PDF)</a>{d.signatureStatus === 'SIGNED' ? <Tag tone="go">Signed by {d.signedByName}</Tag> : <Tag>Not signed</Tag>}</div>
              {d.signatureStatus !== 'SIGNED' ? <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void docs.run(async () => { await api(`/api/sales/${id}/documents/${d.id}/sign`, 'POST', { signedByName: signer[d.id] }); await reload(); }); }}><input className="field" aria-label="Name of the person who signed on paper" placeholder="Who signed on paper?" required value={signer[d.id] ?? ''} onChange={(e) => setSigner({ ...signer, [d.id]: e.target.value })} /><button className="btn btn-line" disabled={docs.busy}>Mark signed</button></form> : null}</li>)}</ul>
            <ErrorNote>{docs.error}</ErrorNote>
          </section>

          <section className="panel">
            <h2>Trade-in</h2>
            {sale.tradeIns.map((t: any) => <p key={t.id} className="mt-2">{carName(t)}, {usd(t.appraisedValue)}{t.payoffAmount ? `, owes ${usd(t.payoffAmount)}` : ''}</p>)}
            {open ? <form className="mt-3 grid grid-cols-2 gap-3" onSubmit={async (e) => { e.preventDefault(); if (await trade.run(() => api(`/api/sales/${id}/trade-ins`, 'POST', { vin: tradeForm.vin.trim() || undefined, mileage: toNumber(tradeForm.mileage), appraisedValue: toNumber(tradeForm.appraisedValue), payoffAmount: toNumber(tradeForm.payoffAmount) }))) { setTradeForm({ vin: '', mileage: '', appraisedValue: '', payoffAmount: '' }); await reload(); } }}>
              <Field label="VIN (optional)"><TextInput maxLength={17} value={tradeForm.vin} onChange={(v) => setTradeForm({ ...tradeForm, vin: v.toUpperCase() })} /></Field>
              <Field label="Mileage"><TextInput inputMode="numeric" value={tradeForm.mileage} onChange={(mileage) => setTradeForm({ ...tradeForm, mileage })} /></Field>
              <Field label="You will give"><MoneyInput required value={tradeForm.appraisedValue} onChange={(appraisedValue) => setTradeForm({ ...tradeForm, appraisedValue })} /></Field>
              <Field label="They still owe"><MoneyInput value={tradeForm.payoffAmount} onChange={(payoffAmount) => setTradeForm({ ...tradeForm, payoffAmount })} /></Field>
              <div className="col-span-2 grid gap-2"><ErrorNote>{trade.error}</ErrorNote><button className="btn btn-line justify-self-start" disabled={trade.busy}>Add trade-in</button></div>
            </form> : null}
          </section>

          <section className="panel">
            <h2>Financing</h2>
            {(financing.data ?? []).map((f) => <p key={f.id} className="mt-2">{f.lenderName ?? 'Lender not set'}: {usd(f.principal)} at {f.apr}% for {f.termMonths} months. <strong className="num">${f.payment.monthlyPayment.toFixed(2)} a month</strong>, ${f.payment.totalInterest.toFixed(2)} interest in total.</p>)}
            {open ? <form className="mt-3 grid grid-cols-2 gap-3" onSubmit={async (e) => { e.preventDefault(); if (await loan.run(() => api(`/api/sales/${id}/financing`, 'POST', { lenderName: loanForm.lenderName.trim() || undefined, principal: toNumber(loanForm.principal), apr: toNumber(loanForm.apr), termMonths: toNumber(loanForm.termMonths) }))) { setLoanForm({ lenderName: '', principal: '', apr: '', termMonths: '' }); await financing.reload(); } }}>
              <Field label="Lender" className="col-span-2"><TextInput value={loanForm.lenderName} onChange={(lenderName) => setLoanForm({ ...loanForm, lenderName })} /></Field>
              <Field label="Amount"><MoneyInput required value={loanForm.principal} onChange={(principal) => setLoanForm({ ...loanForm, principal })} /></Field>
              <Field label="Rate (APR %)"><TextInput required inputMode="decimal" value={loanForm.apr} onChange={(apr) => setLoanForm({ ...loanForm, apr })} /></Field>
              <Field label="Months"><TextInput required inputMode="numeric" value={loanForm.termMonths} onChange={(termMonths) => setLoanForm({ ...loanForm, termMonths })} /></Field>
              <div className="col-span-2 grid gap-2"><ErrorNote>{loan.error}</ErrorNote><button className="btn btn-line justify-self-start" disabled={loan.busy}>Work out the payment</button></div>
            </form> : null}
          </section>
        </div>
      </div>
    </>
  );
}
