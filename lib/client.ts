'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string[]> = {}) {
    super(message);
  }
}

function csrfCookie() {
  return document.cookie.split('; ').find((part) => part.startsWith('csrf_token='))?.slice('csrf_token='.length);
}

async function csrfToken() {
  if (!csrfCookie()) await fetch('/api/auth/csrf', { cache: 'no-store' });
  return csrfCookie() ?? '';
}

let refreshing: Promise<boolean> | null = null;

/** Sign-ins last 15 minutes; this renews one without the dealer noticing.
 * Shared so several requests failing together only renew once. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const response = await fetch('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': await csrfToken() } });
      return response.ok;
    } catch {
      return false;
    } finally {
      setTimeout(() => { refreshing = null; }, 0);
    }
  })();
  return refreshing;
}

export async function api<T = any>(url: string, method = 'GET', body?: unknown, retry = true): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: 'no-store',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'x-csrf-token': await csrfToken() } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError('No connection. Check your signal and try again.', 0);
  }

  if (response.status === 401 && retry && !url.startsWith('/api/auth/')) {
    if (await refreshSession()) return api<T>(url, method, body, false);
    window.location.href = `/?next=${encodeURIComponent(window.location.pathname)}`;
  }

  const payload = await response.json().catch(() => null);
  if (!payload?.ok) {
    const fields = payload?.error?.details?.fieldErrors ?? {};
    const first = Object.entries(fields as Record<string, string[]>)[0];
    const message = first ? `${label(first[0])}: ${first[1][0]}` : payload?.error?.message ?? 'Something went wrong. Try again.';
    throw new ApiError(message, response.status, fields);
  }
  return payload.data as T;
}

function label(key: string) {
  const words = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function useApi<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!url) return;
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [url]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, reload };
}

/** Runs one action at a time and keeps its error next to the button. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}

export * from '@/lib/format';
