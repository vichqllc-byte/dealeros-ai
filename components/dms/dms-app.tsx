'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { apiSend } from '@/lib/client/api';
import { cn } from '@/lib/utils';
import type { DmsData } from '@/lib/server/dms/load-dms';
import { Accounting, Customers, Inventory, Loans, Parts, Reports, Service, Today } from '@/components/dms/panels';
import { Desk } from '@/components/dms/desk';
import type { Act } from '@/components/dms/ui';

const TABS = [['today', 'Today'], ['inventory', 'Inventory'], ['deals', 'Deals'], ['customers', 'Customers'], ['loans', 'Loans'], ['service', 'Service'], ['parts', 'Parts'], ['money', 'Money'], ['reports', 'Reports']] as const;
export type TabId = (typeof TABS)[number][0];
export type PanelProps = { data: DmsData; act: Act; busy: boolean; go: (tab: TabId) => void };

export function DmsApp({ data }: { data: DmsData }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>('today');
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const busy = sending || refreshing;

  useEffect(() => {
    const read = () => { const h = window.location.hash.slice(1); if (TABS.some(([id]) => id === h)) setTab(h as TabId); };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (!notice || notice.bad) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const go = (next: TabId) => { setTab(next); window.history.replaceState(null, '', `#${next}`); window.scrollTo({ top: 0 }); };
  const act: Act = async (name, body) => {
    setSending(true);
    setNotice(null);
    try {
      const result = await apiSend<{ summary: string }>(`/api/dms/actions/${name}`, 'POST', body);
      setNotice({ text: result.summary, bad: false });
      startRefresh(() => router.refresh());
      return true;
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'That did not save. Try again.', bad: true });
      return false;
    } finally {
      setSending(false);
    }
  };
  const props = { data, act, busy, go };

  return (
    <div className="grid gap-4 pb-24">
      <div role="tablist" aria-label="DMS sections" className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto border-b border-border bg-background px-4 py-2 lg:mx-0 lg:px-0">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)} className={cn('min-h-11 shrink-0 rounded-lg px-3.5 text-sm font-semibold', tab === id ? 'bg-primary text-white' : 'text-neutral-700 hover:bg-neutral-100')}>{label}</button>)}
      </div>
      {tab === 'today' ? <Today {...props} /> : null}
      {tab === 'inventory' ? <Inventory {...props} /> : null}
      {tab === 'deals' ? <Desk {...props} /> : null}
      {tab === 'customers' ? <Customers {...props} /> : null}
      {tab === 'loans' ? <Loans {...props} /> : null}
      {tab === 'service' ? <Service {...props} /> : null}
      {tab === 'parts' ? <Parts {...props} /> : null}
      {tab === 'money' ? <Accounting {...props} /> : null}
      {tab === 'reports' ? <Reports {...props} /> : null}
      {notice ? (
        <div role={notice.bad ? 'alert' : 'status'} className={cn('fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg', notice.bad ? 'border-red-300 bg-red-50 text-red-900' : 'border-green-300 bg-green-50 text-green-900')}>
          <span>{notice.text}</span><button type="button" className="min-h-11 px-2 font-semibold" onClick={() => setNotice(null)}>Close</button>
        </div>
      ) : null}
    </div>
  );
}
