'use client';

import { STAGE_LABEL, usd, useApi, carName } from '@/lib/client';
import { Empty, Figure, Loading, PageHead } from '@/components/app/ui';

function Bars({ rows }: { rows: Array<[string, number]> }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return <ul className="mt-3 grid gap-2.5">{rows.map(([label, n]) => <li key={label} className="grid grid-cols-[130px_1fr_32px] items-center gap-3"><span className="truncate" title={label}>{label}</span><span className="h-3 rounded-sm bg-page"><span className="block h-3 rounded-sm bg-gold" style={{ width: `${(n / max) * 100}%` }} /></span><span className="num text-right font-semibold">{n}</span></li>)}</ul>;
}

export function Reports() {
  const { data, error, reload } = useApi('/api/analytics/dashboard');
  const stock = useApi('/api/inventory/analytics');
  const { data: sales } = useApi<any[]>('/api/sales');
  if (!data || !stock.data) return <Loading error={error ?? stock.error} retry={() => { void reload(); void stock.reload(); }} />;
  const noCost = (sales ?? []).filter((s) => s.status === 'COMPLETED' && s.vehicle.acquisitionCost == null);

  return (
    <>
      <PageHead title="Reports" note="Counts finished sales. Updates within 30 seconds of a change."><a className="btn btn-line" href="/api/analytics/dashboard/export?format=xlsx">Download Excel</a></PageHead>
      {noCost.length ? <p className="mb-4 rounded-md bg-gold-wash px-4 py-3 text-gold-deep">Profit is overstated: {noCost.map((s) => carName(s.vehicle)).join(', ')} {noCost.length === 1 ? 'has' : 'have'} no purchase price. Add it on the car page.</p> : null}
      <section className="panel">
        {data.salesPerformance.salesCount === 0 ? <Empty title="No finished sales yet">Mark a sale as sold and your profit shows here.</Empty> : (
          <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Figure label="Cars sold" value={data.salesPerformance.salesCount} />
            <Figure label="Sales total" value={usd(data.revenue)} />
            <Figure label="Profit after costs" value={usd(data.netProfit)} tone={data.netProfit >= 0 ? 'go' : 'stop'} />
            <Figure label="Return on money spent" value={`${Math.round(data.roi * 100)}%`} />
            <Figure label="Average sale price" value={usd(data.salesPerformance.averageSalePrice)} />
            <Figure label="Average days to sell" value={data.averageDaysToSell} />
          </dl>
        )}
      </section>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="panel"><h2>Cars by stage</h2>{stock.data.totalVehicles ? <Bars rows={Object.entries(STAGE_LABEL).map(([k, label]) => [label, stock.data.countByStage[k] ?? 0])} /> : <p className="mt-2 text-mute">No cars yet.</p>}</section>
        <section className="panel"><h2>Where cars come from</h2>{Object.keys(data.acquisitionSources).length ? <Bars rows={Object.entries(data.acquisitionSources as Record<string, number>).map(([k, n]) => [k === 'Unspecified' ? 'Not recorded' : k, n])} /> : <p className="mt-2 text-mute">No cars yet.</p>}</section>
      </div>
    </>
  );
}
