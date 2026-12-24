'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/auth/password-input';
import { apiSend, markSignedIn, renewSignIn, signedInAt } from '@/lib/client/api';

type Mode = 'login' | 'register' | 'forgot';
const homeFor = (role?: string) => (role === 'VENDOR_MANAGER' ? '/vendor' : role === 'DEALER_BUYER' ? '/dealer' : '/dms');

export function AuthGateway() {
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [login, setLogin] = useState({ email: '', password: '', rememberMe: true });
  const [register, setRegister] = useState({ email: '', password: '', firstName: '', lastName: '', organizationName: '' });

  // Coming back after a break: renew quietly instead of asking for the password again.
  useEffect(() => {
    if (!signedInAt()) return;
    renewSignIn().then((ok) => { if (ok) window.location.reload(); }).catch(() => {});
  }, []);

  function open(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function signIn(email: string, password: string, rememberMe: boolean) {
    const result = await apiSend<{ user: { role: string } }>('/api/auth/login', 'POST', { email: email.trim(), password, rememberMe });
    markSignedIn(true);
    window.location.href = homeFor(result.user.role);
  }

  async function run(event: React.FormEvent, action: () => Promise<void>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setLoading(false);
    }
  }

  const submitLogin = (event: React.FormEvent) => run(event, async () => {
    if (!login.email.trim() || !login.password) throw new Error('Type your email and password.');
    await signIn(login.email, login.password, login.rememberMe);
  });

  const submitRegister = (event: React.FormEvent) => run(event, async () => {
    if (!register.firstName.trim() || !register.lastName.trim() || !register.organizationName.trim() || !register.email.trim()) throw new Error('Fill in your first name, last name, organization and email.');
    if (register.password.length < 12) throw new Error('Your password is too short. Use at least 12 characters.');
    try {
      await apiSend('/api/auth/register', 'POST', { ...register, email: register.email.trim() });
    } catch (e) {
      if (e instanceof Error && /already registered/i.test(e.message)) {
        setLogin({ ...login, email: register.email.trim() });
        setMode('login');
        throw new Error('That email already has an account. Sign in, or tap Forgot password.');
      }
      throw e;
    }
    await signIn(register.email, register.password, true);
  });

  const submitForgot = (event: React.FormEvent) => run(event, async () => {
    if (!login.email.trim()) throw new Error('Type the email you registered with.');
    await apiSend('/api/auth/password-reset/request', 'POST', { email: login.email.trim() });
    setNotice('If that email has an account, a reset link is ready. Emails are not turned on yet, so ask the site owner for the link. It works for 1 hour.');
  });

  const tab = (id: Mode, label: string) => <button type="button" className={`min-h-11 flex-1 rounded-md px-3 py-2 text-sm font-semibold ${mode === id ? 'bg-white shadow-sm' : ''}`} onClick={() => open(id)}>{label}</button>;

  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="order-2 rounded-3xl border border-border bg-white p-6 shadow-sm sm:p-8 lg:order-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">DealerOS</p>
          <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">Know your real profit on every car</h1>
          <p className="mt-4 max-w-xl text-neutral-600">Track what each car cost you, write deals, take loan payments and see your profit, all from your phone.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {['Inventory and costs', 'Deals and sales tax', 'Customers and follow-ups', 'Buy here, pay here loans', 'Service and parts', 'Profit and reports'].map((item) => (
              <div key={item} className="rounded-xl border border-border bg-neutral-50 px-3 py-2 text-sm font-medium text-neutral-700">{item}</div>
            ))}
          </div>
        </section>

        <Card className="order-1 p-6 lg:order-2">
          <div className="mb-5 flex gap-2 rounded-lg bg-neutral-100 p-1">{tab('login', 'Login')}{tab('register', 'Register')}</div>

          {mode === 'login' ? (
            <form onSubmit={submitLogin} noValidate className="grid gap-3">
              <Input placeholder="Email" aria-label="Email" type="email" autoComplete="username" autoCapitalize="none" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} />
              <PasswordInput placeholder="Password" aria-label="Password" autoComplete="current-password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} />
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-primary" checked={login.rememberMe} onChange={(e) => setLogin({ ...login, rememberMe: e.target.checked })} />Keep me signed in for 30 days</label>
              <Button type="submit" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</Button>
              <button type="button" onClick={() => open('forgot')} className="min-h-11 text-sm font-semibold text-primary underline">Forgot password?</button>
            </form>
          ) : mode === 'forgot' ? (
            <form onSubmit={submitForgot} noValidate className="grid gap-3">
              <h2 className="text-lg font-semibold">Reset your password</h2>
              <Input placeholder="Email" aria-label="Email" type="email" autoComplete="username" autoCapitalize="none" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} />
              <Button type="submit" disabled={loading}>{loading ? 'Working...' : 'Make a reset link'}</Button>
              <button type="button" onClick={() => open('login')} className="min-h-11 text-sm font-semibold text-primary underline">Back to sign in</button>
            </form>
          ) : (
            <form onSubmit={submitRegister} noValidate className="grid gap-3">
              <Input placeholder="First name" aria-label="First name" autoComplete="given-name" value={register.firstName} onChange={(e) => setRegister({ ...register, firstName: e.target.value })} />
              <Input placeholder="Last name" aria-label="Last name" autoComplete="family-name" value={register.lastName} onChange={(e) => setRegister({ ...register, lastName: e.target.value })} />
              <Input placeholder="Organization" aria-label="Organization" autoComplete="organization" value={register.organizationName} onChange={(e) => setRegister({ ...register, organizationName: e.target.value })} />
              <Input placeholder="Email" aria-label="Email" type="email" autoComplete="username" autoCapitalize="none" value={register.email} onChange={(e) => setRegister({ ...register, email: e.target.value })} />
              <PasswordInput placeholder="Password" aria-label="Password" autoComplete="new-password" aria-describedby="password-rules" value={register.password} onChange={(e) => setRegister({ ...register, password: e.target.value })} />
              <p id="password-rules" className={`text-sm ${register.password.length >= 12 ? 'text-emerald-700' : 'text-neutral-600'}`}>
                {register.password.length >= 12
                  ? 'Good length. It must not contain the first part of your email.'
                  : `Use at least 12 characters${register.password.length ? ` (${12 - register.password.length} more to go)` : ''}. Do not use the first part of your email.`}
              </p>
              <Button type="submit" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</Button>
            </form>
          )}

          {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
          {notice ? <p role="status" className="mt-3 text-sm text-neutral-700">{notice}</p> : null}
        </Card>
      </div>
    </main>
  );
}
