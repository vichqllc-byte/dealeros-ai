'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordInput } from '@/components/auth/password-input';
import { apiSend } from '@/lib/client/api';

export function ResetPasswordForm() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') ?? '');
    // Keep the one-time code out of the address bar and history.
    window.history.replaceState(null, '', '/reset-password');
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 12) { setError('Use at least 12 characters.'); return; }
    setBusy(true);
    setError(null);
    try {
      await apiSend('/api/auth/password-reset/confirm', 'POST', { token, newPassword: password });
      setDone(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(/reset token/i.test(message) ? 'This link was already used or is over 1 hour old. Make a new one from Forgot password.' : message || 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <Card className="mx-auto w-full max-w-md p-6">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {done ? (
          <div className="mt-4 grid gap-3"><p>Your password is changed.</p><a href="/" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white">Sign in</a></div>
        ) : token === '' ? (
          <p className="mt-4">This link is missing its code. <a href="/" className="font-semibold text-primary underline">Go to sign in</a> and tap Forgot password.</p>
        ) : (
          <form onSubmit={submit} className="mt-4 grid gap-3">
            <PasswordInput placeholder="New password" aria-label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="text-sm text-neutral-600">Use at least 12 characters. Do not use the first part of your email.</p>
            <Button type="submit" disabled={busy || !token}>{busy ? 'Saving...' : 'Save new password'}</Button>
          </form>
        )}
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      </Card>
    </main>
  );
}
