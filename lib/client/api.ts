const CSRF_COOKIE = 'csrf_token';
const CSRF_HEADER = 'x-csrf-token';

function readCookie(name: string): string | null {
  const match = document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

async function csrfToken(): Promise<string | null> {
  const existing = readCookie(CSRF_COOKIE);
  if (existing) return existing;
  await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
  return readCookie(CSRF_COOKIE);
}

function fieldLabel(key: string) {
  const words = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const SIGNED_IN_HINT = 'dealeros_signed_in_at';
export function markSignedIn(on: boolean) {
  try { if (on) localStorage.setItem(SIGNED_IN_HINT, String(Date.now())); else localStorage.removeItem(SIGNED_IN_HINT); } catch { /* storage can be blocked */ }
}
export function signedInAt(): number | null {
  try { return Number(localStorage.getItem(SIGNED_IN_HINT)) || null; } catch { return null; }
}

/** The sign-in pass lasts 15 minutes; this swaps it for a new one. Runs in one
 * tab at a time, because each renewal cancels the one before it. */
export async function renewSignIn(): Promise<boolean> {
  const started = Date.now();
  const renew = async () => {
    if ((signedInAt() ?? 0) > started) return true; // another tab just did it
    const token = await csrfToken();
    const response = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin', headers: token ? { [CSRF_HEADER]: token } : {} });
    if (response.ok) markSignedIn(true);
    else if (response.status === 401) markSignedIn(false);
    return response.ok;
  };
  return navigator.locks ? navigator.locks.request('dealeros-renew', renew) : renew();
}

/** One place for every browser -> API call: always sends the CSRF token,
 * and turns validation errors into a sentence a dealer can act on. */
export async function apiSend<T = any>(url: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', body?: unknown, retried = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    const token = await csrfToken();
    if (token) headers[CSRF_HEADER] = token;
  }
  const response = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const payload = await response.json().catch(() => null);
  if (!payload) throw new Error('The server did not answer. Please try again.');
  if (!payload.ok) {
    if (response.status === 401 && !retried && !url.startsWith('/api/auth/') && (await renewSignIn())) return apiSend<T>(url, method, body, true);
    if (response.status === 401 && !url.startsWith('/api/auth/')) throw new Error('You have been signed out. Go to Home and sign in again.');
    const fields = payload.error?.details?.fieldErrors as Record<string, string[]> | undefined;
    const parts = fields ? Object.entries(fields).filter(([, v]) => v?.[0]).map(([k, v]) => `${fieldLabel(k)}: ${v[0]}`) : [];
    throw new Error(parts.length ? parts.join('. ') : payload.error?.message ?? 'Request failed');
  }
  return payload.data as T;
}
