'use client';

import { useEffect, useState } from 'react';
import { api, dayTime, ROLE_LABEL, toNumber, usd, useAction, useApi } from '@/lib/client';
import { ErrorNote, Field, Loading, MoneyInput, PageHead, Tag, TextInput } from '@/components/app/ui';

const ROLES = ['DEALER_OWNER', 'DEALER_BUYER', 'VENDOR_MANAGER'];

export function SettingsPage({ canManage, billingReady }: { canManage: boolean; billingReady: boolean }) {
  const { data: org, error, reload } = useApi('/api/organization');
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const save = useAction();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (org) setForm({ name: org.name, phone: org.phone ?? '', address: org.address ?? '', website: org.website ?? '', targetRoiPercent: String(org.targetRoiPercent), maxPurchasePrice: org.maxPurchasePrice == null ? '' : String(Number(org.maxPurchasePrice)), defaultTransportCost: String(Number(org.defaultTransportCost)), defaultAuctionFees: String(Number(org.defaultAuctionFees)) });
  }, [org]);
  if (!form) return <Loading error={error} retry={reload} />;
  const set = (key: string) => (value: string) => { setSaved(false); setForm({ ...form, [key]: value }); };

  return (
    <>
      <PageHead title="Settings" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form className="panel grid gap-6" onSubmit={async (e) => {
          e.preventDefault();
          const text = (v: string) => v.trim() || null;
          setSaved(await save.run(async () => { await api('/api/organization', 'PATCH', { name: form.name.trim(), phone: text(form.phone), address: text(form.address), website: text(form.website), targetRoiPercent: toNumber(form.targetRoiPercent), maxPurchasePrice: toNumber(form.maxPurchasePrice) ?? null, defaultTransportCost: toNumber(form.defaultTransportCost) ?? 0, defaultAuctionFees: toNumber(form.defaultAuctionFees) ?? 0 }); await reload(); }));
        }}>
          <fieldset disabled={!canManage} className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-3 text-lg font-bold">Buying rules</legend>
            <Field label="Profit you want (%)" hint="Profit divided by everything you spend."><TextInput required inputMode="numeric" value={form.targetRoiPercent} onChange={set('targetRoiPercent')} /></Field>
            <Field label="Most you pay for a car" hint="Leave blank for no limit."><MoneyInput value={form.maxPurchasePrice} onChange={set('maxPurchasePrice')} /></Field>
            <Field label="Usual transport cost"><MoneyInput value={form.defaultTransportCost} onChange={set('defaultTransportCost')} /></Field>
            <Field label="Usual auction fees"><MoneyInput value={form.defaultAuctionFees} onChange={set('defaultAuctionFees')} /></Field>
          </fieldset>
          <fieldset disabled={!canManage} className="grid gap-3 border-t border-line pt-5">
            <legend className="float-left mb-3 w-full text-lg font-bold">Your business</legend>
            <p className="clear-both text-sm text-mute">Your name, phone and address go on the ads you write.</p>
            <Field label="Business name"><TextInput required value={form.name} onChange={set('name')} /></Field>
            <Field label="Phone"><TextInput type="tel" value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Address"><TextInput value={form.address} onChange={set('address')} /></Field>
            <Field label="Website"><TextInput value={form.website} onChange={set('website')} /></Field>
          </fieldset>
          <ErrorNote>{save.error}</ErrorNote>
          {canManage ? <button className="btn btn-gold justify-self-start" disabled={save.busy}>{saved ? 'Saved' : 'Save settings'}</button> : <p className="text-mute">Only the owner can change these.</p>}
        </form>
        <div className="grid gap-6">
          <Team canManage={canManage} />
          <Devices />
          <Password />
          {canManage ? <Billing ready={billingReady} /> : null}
        </div>
      </div>
    </>
  );
}

function Team({ canManage }: { canManage: boolean }) {
  const members = useApi('/api/team/members');
  const invites = useApi('/api/team/invitations');
  const [form, setForm] = useState({ email: '', role: 'DEALER_BUYER' });
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  const pending = (invites.data?.invitations ?? []).filter((i: any) => i.status === 'PENDING');
  return (
    <section className="panel">
      <h2>Team</h2>
      <ul className="mt-3 divide-y divide-line">{(members.data?.members ?? []).map((m: any) => (
        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="font-semibold">{m.user.firstName} {m.user.lastName}</p><p className="truncate text-sm text-mute">{m.user.email}</p></div>
          {canManage ? <div className="flex gap-2"><select className="field w-auto" aria-label={`Role for ${m.user.firstName}`} value={m.role} disabled={busy} onChange={(e) => run(async () => { await api(`/api/team/members/${m.id}`, 'PATCH', { role: e.target.value }).finally(members.reload); })}>{(ROLES.includes(m.role) ? ROLES : [...ROLES, m.role]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>{(members.data.members.length > 1) ? <button className="btn btn-stop" disabled={busy} onClick={() => { if (window.confirm(`Remove ${m.user.firstName} from the team? They lose access right away.`)) void run(async () => { await api(`/api/team/members/${m.id}`, 'DELETE'); await members.reload(); }); }}>Remove</button> : null}</div> : <Tag>{ROLE_LABEL[m.role]}</Tag>}
        </li>))}
        {pending.map((i: any) => <li key={i.id} className="flex items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="truncate">{i.email}</p><p className="text-sm text-mute">Invited as {ROLE_LABEL[i.role].toLowerCase()}, not joined yet</p></div>{canManage ? <button className="btn btn-stop" disabled={busy} onClick={() => run(async () => { await api(`/api/team/invitations/${i.id}`, 'DELETE'); await invites.reload(); })}>Cancel</button> : null}</li>)}
      </ul>
      {canManage ? (
        <form className="mt-3 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_130px] sm:items-end" onSubmit={(e) => { e.preventDefault(); void run(async () => { const res = await api('/api/team/invitations', 'POST', form); setLink({ email: form.email, url: res.invitation.inviteUrl }); setCopied(false); setForm({ ...form, email: '' }); await invites.reload(); }); }}>
          <Field label="Add someone by email"><TextInput type="email" required value={form.email} onChange={(email) => setForm({ ...form, email })} /></Field>
          <Field label="Role"><select className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
          <div className="grid gap-2 sm:col-span-2"><ErrorNote>{error}</ErrorNote><button className="btn btn-ink justify-self-start" disabled={busy}>Make an invite link</button></div>
        </form>
      ) : null}
      {link ? <div className="mt-3 rounded-md bg-gold-wash p-3"><p>Send this link to {link.email}. It works for 7 days and shows only once.</p><p className="mt-1 break-all text-sm">{link.url}</p><button className="btn btn-line mt-2" onClick={() => navigator.clipboard.writeText(link.url).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy link'}</button></div> : null}
    </section>
  );
}

function Devices() {
  const { data, reload } = useApi('/api/account/sessions');
  const { busy, error, run } = useAction();
  const rows: any[] = data?.sessions ?? [];
  return (
    <section className="panel">
      <h2>Signed-in devices</h2>
      <ul className="mt-2 divide-y divide-line">{rows.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-medium">{device(s.userAgent)}</p><p className="text-sm text-mute">Signed in {dayTime(s.createdAt)}</p></div>{s.isCurrent ? <Tag tone="go">This device</Tag> : <button className="btn btn-line" disabled={busy} onClick={() => run(async () => { await api(`/api/account/sessions/${s.id}`, 'DELETE'); await reload(); })}>Sign out</button>}</li>)}</ul>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}

function Password() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <form className="panel grid gap-3" onSubmit={async (e) => { e.preventDefault(); setDone(false); if (await run(() => api('/api/account/password', 'POST', form))) { setDone(true); setForm({ currentPassword: '', newPassword: '' }); } }}>
      <h2>Change password</h2>
      <Field label="Current password"><TextInput type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(currentPassword) => setForm({ ...form, currentPassword })} /></Field>
      <Field label="New password" hint="At least 12 characters."><TextInput type="password" autoComplete="new-password" minLength={12} required value={form.newPassword} onChange={(newPassword) => setForm({ ...form, newPassword })} /></Field>
      <ErrorNote>{error}</ErrorNote>
      {done ? <p role="status" className="font-medium text-go">Password changed. Other devices were signed out.</p> : null}
      <button className="btn btn-ink justify-self-start" disabled={busy}>Change password</button>
    </form>
  );
}

const device = (ua: string | null) => {
  if (!ua) return 'Unknown device';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser';
  return `${browser} on ${os}`;
};

function Billing({ ready }: { ready: boolean }) {
  const { data } = useApi(ready ? '/api/billing/subscription' : null);
  const { busy, error, run } = useAction();
  if (!ready) return null;
  const sub = data?.subscription;
  const here = typeof window === 'undefined' ? '' : `${window.location.origin}/dealer/settings`;
  return (
    <section className="panel">
      <h2>Plan</h2>
      {sub?.stripeCustomerId || sub?.stripeSubscriptionId ? <button className="btn btn-line mt-3" disabled={busy} onClick={() => run(async () => { const r = await api('/api/billing/portal', 'POST', { returnUrl: here }); window.location.href = r.portalUrl ?? r.url; })}>Manage my plan</button> : <ul className="mt-2 divide-y divide-line">{(data?.plans ?? []).map((p: any) => <li key={p.key} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{p.name}, {usd(p.monthlyPriceCents / 100)} a month</p><p className="text-sm text-mute">{p.features.join(', ')}</p></div><button className="btn btn-line" disabled={busy} onClick={() => run(async () => { const r = await api('/api/billing/checkout', 'POST', { planKey: p.key, interval: 'monthly', successUrl: here, cancelUrl: here }); window.location.href = r.checkoutUrl; })}>Choose</button></li>)}</ul>}
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
