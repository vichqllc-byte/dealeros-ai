'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiSend, markSignedIn, renewSignIn, signedInAt } from '@/lib/client/api';
import { cn } from '@/lib/utils';

const LINKS: Array<{ href: string; label: string; roles: string[] }> = [
  { href: '/', label: 'Home', roles: ['DEALER_OWNER', 'DEALER_BUYER', 'VENDOR_MANAGER', 'ADMIN'] },
  { href: '/dms', label: 'DMS', roles: ['DEALER_OWNER', 'ADMIN'] },
  { href: '/dealer', label: 'Buying', roles: ['DEALER_OWNER', 'DEALER_BUYER', 'ADMIN'] },
  { href: '/analytics', label: 'Analytics', roles: ['DEALER_OWNER', 'DEALER_BUYER', 'ADMIN'] },
  { href: '/vendor', label: 'Vendor', roles: ['VENDOR_MANAGER', 'ADMIN'] },
  { href: '/admin', label: 'Admin', roles: ['ADMIN'] }
];

export function AppNav({ role }: { role: string }) {
  const pathname = usePathname();
  const [error, setError] = useState<string | null>(null);

  // Keep the dealer signed in while the page is open or when they come back to it.
  useEffect(() => {
    const TEN_MINUTES = 10 * 60 * 1000;
    const check = () => {
      if (document.visibilityState === 'visible' && Date.now() - (signedInAt() ?? 0) > TEN_MINUTES) void renewSignIn().catch(() => false);
    };
    check();
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, []);

  async function logout() {
    try {
      await apiSend('/api/auth/logout', 'POST');
      markSignedIn(false);
      window.location.href = '/';
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not log out');
    }
  }

  return (
    <nav aria-label="Main" className="flex flex-wrap gap-0.5 lg:gap-1 text-sm lg:grid">
      {LINKS.filter((link) => link.roles.includes(role)).map((link) => {
        const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
        return (
          <a key={link.href} href={link.href} aria-current={active ? 'page' : undefined}
            className={cn('inline-flex min-h-11 items-center rounded-lg px-2.5 py-2 lg:px-3', active ? 'bg-primary font-semibold text-white' : 'hover:bg-neutral-100')}>
            {link.label}
          </a>
        );
      })}
      <button type="button" onClick={logout} className="inline-flex min-h-11 items-center rounded-lg px-2.5 py-2 text-left lg:px-3 text-red-700 hover:bg-red-50">Log out</button>
      {error ? <p className="px-3 text-xs text-red-700">{error}</p> : null}
    </nav>
  );
}
