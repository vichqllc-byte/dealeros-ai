'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart3, CarFront, Gauge, Handshake, ListChecks, LogOut, Menu, MessageCircleQuestion, Receipt, Settings, SunMedium, Users, X } from 'lucide-react';
import { api, refreshSession } from '@/lib/client';

const DEALER_NAV = [
  { href: '/dealer', label: 'Today', icon: SunMedium },
  { href: '/dealer/check', label: 'Check a car', icon: Gauge },
  { href: '/dealer/inventory', label: 'Inventory', icon: CarFront },
  { href: '/dealer/customers', label: 'Customers', icon: Users },
  { href: '/dealer/deals', label: 'Deals', icon: Handshake },
  { href: '/dealer/sales', label: 'Sales', icon: Receipt },
  { href: '/dealer/follow-ups', label: 'Follow-ups', icon: ListChecks },
  { href: '/dealer/reports', label: 'Reports', icon: BarChart3 },
  { href: '/dealer/ask', label: 'Ask', icon: MessageCircleQuestion },
  { href: '/dealer/settings', label: 'Settings', icon: Settings }
];

const RENEW_EVERY_MS = 10 * 60 * 1000;

export function Shell({ business, email, dealer = true, canSell = true, children }: { business: string; email: string; dealer?: boolean; canSell?: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const nav = dealer ? DEALER_NAV.filter((item) => canSell || item.href !== '/dealer/sales') : [];
  const active = (href: string) => (href === '/dealer' ? pathname === href : pathname.startsWith(href));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const timer = setInterval(() => void refreshSession(), RENEW_EVERY_MS);
    return () => clearInterval(timer);
  }, []);

  async function signOut() {
    await api('/api/auth/logout', 'POST').catch(() => undefined);
    window.location.href = '/';
  }

  const links = (
    <nav aria-label="Main" className="grid gap-0.5">
      {nav.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href as Route} aria-current={active(href) ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-md px-3 font-medium ${active(href) ? 'bg-gold font-semibold text-ink' : 'text-[#c9ccd1] hover:bg-coal hover:text-white'}`}>
          <Icon size={19} aria-hidden />{label}
        </Link>
      ))}
    </nav>
  );

  const account = (
    <div className="border-t border-[#33363c] pt-4 text-sm text-[#a9adb5]">
      <p className="truncate px-3">{email}</p>
      <button onClick={signOut} className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-[15px] font-medium text-[#c9ccd1] hover:bg-coal hover:text-white"><LogOut size={19} aria-hidden />Sign out</button>
    </div>
  );

  const brand = (
    <div>
      <p className="text-[19px] font-extrabold leading-tight text-gold" style={{ fontStretch: '115%' }}>DealerOS AI</p>
      <p className="truncate text-sm text-[#a9adb5]">{business}</p>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-gold focus:p-3 focus:font-semibold">Skip to content</a>
      <aside className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto bg-ink p-4 lg:flex">
        <div className="px-3 pt-2">{brand}</div>
        {links}
        <div className="mt-auto">{account}</div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-ink px-4 py-2.5 lg:hidden">
        <div className="min-w-0">{brand}</div>
        <button aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)} className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-gold hover:bg-coal">{open ? <X /> : <Menu />}</button>
      </header>
      {open ? <div className="fixed inset-x-0 bottom-0 top-[64px] z-30 grid content-start gap-4 overflow-y-auto bg-ink p-4 lg:hidden">{links}{account}</div> : null}

      <main id="main" className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 lg:px-9 lg:pb-12 lg:pt-9">{children}</main>

      {dealer ? (
        <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {DEALER_NAV.slice(0, 4).map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href as Route} aria-current={active(href) ? 'page' : undefined} className={`grid min-h-[58px] place-items-center content-center gap-0.5 text-xs font-semibold ${active(href) ? 'text-gold-deep' : 'text-mute'}`}><Icon size={21} aria-hidden />{label}</Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
