'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { carName, miles, STAGES, STAGE_LABEL, usd, useApi } from '@/lib/client';
import { Empty, Loading, PageHead, Tag, VerdictTag } from '@/components/app/ui';

export function Inventory() {
  const initial = useSearchParams().get('stage') ?? 'ALL';
  const { data, error, reload } = useApi<any[]>('/api/vehicles');
  const [stage, setStage] = useState(initial);
  const [query, setQuery] = useState('');
  if (!data) return <Loading error={error} retry={reload} />;

  const q = query.trim().toLowerCase();
  const rows = data.filter((v) => (stage === 'ALL' || v.inventoryStage === stage) && `${v.vin ?? ''} ${v.year ?? ''} ${v.make ?? ''} ${v.model ?? ''}`.toLowerCase().includes(q));

  return (
    <>
      <PageHead title="Inventory">
        <a className="btn btn-line" href="/api/inventory/export?format=xlsx">Download Excel</a>
        <Link className="btn btn-gold" href="/dealer/check">Add a car</Link>
      </PageHead>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <input className="field" type="search" aria-label="Search cars" placeholder="Search by VIN, make or model" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="field" aria-label="Show stage" value={stage} onChange={(e) => setStage(e.target.value)}><option value="ALL">Every stage ({data.length})</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]} ({data.filter((v) => v.inventoryStage === s).length})</option>)}</select>
      </div>
      {rows.length === 0 ? <Empty title={data.length ? 'No cars match' : 'No cars yet'}>{data.length ? 'Clear the search or pick another stage.' : <Link className="link" href="/dealer/check">Check your first car</Link>}</Empty> : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {rows.map((v) => (
            <li key={v.id}><Link href={`/dealer/inventory/${v.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 p-4 hover:bg-gold-wash sm:grid-cols-[minmax(0,1fr)_120px_120px_110px]">
              <span className="min-w-0"><span className="block truncate font-semibold">{carName(v)}</span><span className="num block truncate text-sm text-mute">{[v.vin, miles(v.mileage)].filter(Boolean).join(', ')}</span></span>
              <span className="justify-self-end sm:justify-self-start"><Tag tone={v.inventoryStage === 'PUBLISHING' ? 'gold' : v.inventoryStage === 'SOLD' ? 'go' : 'plain'}>{STAGE_LABEL[v.inventoryStage]}</Tag></span>
              <span className="num text-sm sm:text-right">{v.acquisitionCost != null ? `Paid ${usd(v.acquisitionCost)}` : v.vinAnalyses[0]?.decodedPayload?.deal ? `Max ${usd(v.vinAnalyses[0].decodedPayload.deal.maxBid)}` : ''}</span>
              <span className="justify-self-end">{v.inventoryStage === 'ACQUISITION' ? <VerdictTag value={v.vinAnalyses[0]?.recommendation} /> : null}</span>
            </Link></li>
          ))}
        </ul>
      )}
    </>
  );
}
