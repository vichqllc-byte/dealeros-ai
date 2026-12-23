'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, refreshSession, useAction } from '@/lib/client';
import { ErrorNote, Field, TextInput } from '@/components/app/ui';

const PASSWORD_HINT = 'At least 12 characters. A short sentence works well.';

/** A sign-in that timed out but can still be renewed: do it quietly and continue. */
export function Resume({ next, children }: { next: string; children: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { void refreshSession().then((ok) => { if (ok) window.location.replace(next); else setFailed(true); }); }, [next]);
  return failed ? <>{children}</> : <main className="grid min-h-screen place-items-center bg-ink"><p role="status" className="text-lg font-semibold text-gold">Opening your lot…</p></main>;
}

export function AuthForm({ next, emailReady }: { next: string; emailReady: boolean }) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [form, setForm] = useState({ email: '', password: '', firstName: '', lastName: '', organizationName: '', rememberMe: true });
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      if (mode === 'forgot') {
        await api('/api/auth/password-reset/request', 'POST', { email: form.email.trim() });
        setSent(true);
        return;
      }
      const credentials = { email: form.email.trim(), password: form.password };
      if (mode === 'register') await api('/api/auth/register', 'POST', { ...credentials, firstName: form.firstName.trim(), lastName: form.lastName.trim(), organizationName: form.organizationName.trim() || undefined });
      await api('/api/auth/login', 'POST', { ...credentials, rememberMe: form.rememberMe });
      window.location.href = next;
    });
  }

  if (mode === 'forgot') {
    return (
      <div className="grid gap-4">
        <h2>Reset your password</h2>
        {!emailReady ? <p className="text-mute">Reset emails are not turned on yet. Ask the person who runs this site for a reset link.</p> : sent ? <p role="status">If that email has an account, a reset link is on its way. It works for one hour.</p> : (
          <form className="grid gap-4" onSubmit={submit}><Field label="Email"><TextInput type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></Field><ErrorNote>{error}</ErrorNote><button className="btn btn-gold" disabled={busy}>Send reset link</button></form>
        )}
        <button className="link justify-self-start" onClick={() => setMode('login')}>Back to sign in</button>
      </div>
    );
  }

  const joining = mode === 'register';
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <h2 className="text-xl">{joining ? 'Create your account' : 'Sign in'}</h2>
      {joining ? (
        <>
          <div className="grid grid-cols-2 gap-3"><Field label="First name"><TextInput autoComplete="given-name" required value={form.firstName} onChange={set('firstName')} /></Field><Field label="Last name"><TextInput autoComplete="family-name" required value={form.lastName} onChange={set('lastName')} /></Field></div>
          <Field label="Dealership name"><TextInput autoComplete="organization" required value={form.organizationName} onChange={set('organizationName')} /></Field>
        </>
      ) : null}
      <Field label="Email"><TextInput type="email" autoComplete="email" required value={form.email} onChange={set('email')} /></Field>
      <Field label="Password" hint={joining ? PASSWORD_HINT : undefined}><TextInput type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 12 : undefined} required value={form.password} onChange={set('password')} /></Field>
      <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" className="h-5 w-5 accent-[#7d5a08]" checked={form.rememberMe} onChange={(e) => setForm({ ...form, rememberMe: e.target.checked })} />Keep me signed in for 30 days</label>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn btn-gold text-base" disabled={busy}>{busy ? 'One moment…' : joining ? 'Create account' : 'Sign in'}</button>
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" className="link" onClick={() => setMode(joining ? 'login' : 'register')}>{joining ? 'I already have an account' : 'Create an account'}</button>
        {!joining ? <button type="button" className="link" onClick={() => setMode('forgot')}>Forgot password</button> : null}
      </div>
    </form>
  );
}

export function TokenCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-ink p-4"><section className="w-full max-w-md rounded-lg bg-white p-6"><p className="mb-4 font-extrabold text-gold-deep">DealerOS AI</p><h1 className="mb-4">{title}</h1>{children}</section></main>;
}

export function ResetPassword({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  if (!token) return <TokenCard title="This link is incomplete"><p>Open the full link you were sent.</p></TokenCard>;
  return (
    <TokenCard title={done ? 'Password changed' : 'Choose a new password'}>
      {done ? <Link className="btn btn-gold" href="/">Sign in</Link> : <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/api/auth/password-reset/confirm', 'POST', { token, newPassword: password }))) setDone(true); }}><Field label="New password" hint={PASSWORD_HINT}><TextInput type="password" autoComplete="new-password" minLength={12} required value={password} onChange={setPassword} /></Field><ErrorNote>{error}</ErrorNote><button className="btn btn-gold" disabled={busy}>Save password</button></form>}
    </TokenCard>
  );
}

export function AcceptInvitation({ token }: { token: string }) {
  const [form, setForm] = useState({ firstName: '', lastName: '', password: '' });
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  if (!token) return <TokenCard title="This link is incomplete"><p>Open the full link you were sent.</p></TokenCard>;
  return (
    <TokenCard title={done ? 'You are on the team' : 'Join the team'}>
      {done ? <><p className="mb-4">Sign in with the email that was invited and the password you just chose.</p><Link className="btn btn-gold" href="/">Sign in</Link></> : (
        <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/api/invitations/accept', 'POST', { token, ...form }))) setDone(true); }}>
          <div className="grid grid-cols-2 gap-3"><Field label="First name"><TextInput autoComplete="given-name" required value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName })} /></Field><Field label="Last name"><TextInput autoComplete="family-name" required value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName })} /></Field></div>
          <Field label="Choose a password" hint={PASSWORD_HINT}><TextInput type="password" autoComplete="new-password" minLength={12} required value={form.password} onChange={(password) => setForm({ ...form, password })} /></Field>
          <ErrorNote>{error}</ErrorNote><button className="btn btn-gold" disabled={busy}>Join</button>
        </form>
      )}
    </TokenCard>
  );
}
