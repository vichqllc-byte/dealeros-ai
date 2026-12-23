'use client';

import Link from 'next/link';
import { api, carName, day, dayTime, STAGES, STAGE_LABEL, usd, useAction, useApi } from '@/lib/client';
import { Empty, ErrorNote, Figure, Loading, PageHead, VerdictTag } from '@/components/app/ui';

export function Today({ firstName }: { firstName: string }) {
  const vehicles = useApi<any[]>('/api/vehicles');
  const due = useApi<any[]>('/api/crm/follow-ups');
  const appointments = useApi<any[]>('/api/crm/appointments');
  const deals = useApi<any[]>('/api/deals');
  const activity = useApi('/api/account/activity');
  const { busy, error, run } = useAction();

  if (!vehicles.data || !deals.data) return <Loading error={vehicles.error ?? deals.error} retry={() => { void vehicles.reload(); void deals.reload(); }} />;

  const cars = vehicles.data;
  const owned = cars.filter((v) => !['ACQUISITION', 'SOLD'].includes(v.inventoryStage));
  const invested = owned.reduce((sum, v) => { const a = v.vinAnalyses[0]; return sum + Number(v.acquisitionCost ?? 0) + Number(a?.repairEstimate ?? 0) + Number(a?.transportEstimate ?? 0) + Number(a?.feesEstimate ?? 0); }, 0);
  const openDeals = deals.data.filter((d) => !['WON', 'LOST'].includes(d.stage));
  const oldest = [...owned].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 5);
  const looking = cars.filter((v) => v.inventoryStage === 'ACQUISITION').slice(0, 5);
  const upcoming = (appointments.data ?? []).filter((a) => a.status === 'SCHEDULED' && new Date(a.scheduledAt) > new Date(Date.now() - 3600_000)).slice(0, 5);
  const activities: any[] = Array.isArray(activity.data) ? activity.data : activity.data?.activity ?? [];

  if (cars.length === 0) {
    return (
      <>
        <PageHead title={`Welcome, ${firstName}`} />
        <section className="rounded-lg bg-ink p-6 text-white sm:p-8">
          <h2 className="text-2xl text-gold">Start with one car you are thinking about buying</h2>
          <p className="mt-2 max-w-[56ch] text-[#c9ccd1]">Enter the VIN, the mileage and the current bid. You get back the most you should pay. If you buy it, the same car carries through repair, pricing and sale.</p>
          <div className="mt-5 flex flex-wrap gap-3"><Link href="/dealer/check" className="btn btn-gold">Check a car</Link><Link href="/dealer/settings" className="btn border border-[#4a4e56] text-white hover:bg-coal">Set my buying rules</Link></div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHead title={`Today, ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`}><Link href="/dealer/check" className="btn btn-gold">Check a car</Link></PageHead>

      <section className="panel" aria-label="Your lot">
        <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Figure label="Cars you own" value={owned.length} />
          <Figure label="Money tied up in them" value={usd(invested)} />
          <Figure label="Open deals" value={openDeals.length} />
          <Figure label="Value of open deals" value={usd(openDeals.reduce((s, d) => s + Number(d.amount ?? 0), 0))} />
        </dl>
        <ol className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-line sm:grid-cols-4 lg:grid-cols-7">
          {STAGES.map((stage) => {
            const count = cars.filter((v) => v.inventoryStage === stage).length;
            return <li key={stage} className={count ? 'bg-white' : 'bg-page'}><Link href={{ pathname: '/dealer/inventory', query: { stage } }} className="block px-3 py-3 hover:bg-gold-wash"><span className="num block text-xl font-bold">{count}</span><span className="text-sm text-mute">{STAGE_LABEL[stage]}</span></Link></li>;
          })}
        </ol>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-2">Call or text today</h2>
          <ErrorNote>{error}</ErrorNote>
          {due.data?.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">
              {due.data.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0"><p className="font-semibold">{task.title}</p><p className="text-sm text-mute">{[task.customer && `${task.customer.firstName} ${task.customer.lastName}`, task.customer?.phone, `due ${day(task.dueAt)}`].filter(Boolean).join(', ')}</p></div>
                  <button className="btn btn-line" disabled={busy} onClick={() => run(async () => { await api(`/api/crm/tasks/${task.id}`, 'PATCH', { status: 'COMPLETED' }); await due.reload(); })}>Done</button>
                </li>
              ))}
            </ul>
          ) : <Empty title="Nothing is due"><Link className="link" href="/dealer/follow-ups">Add a follow-up</Link></Empty>}
          {upcoming.length ? <><h2 className="mb-2 mt-6">Coming up</h2><ul className="divide-y divide-line rounded-lg border border-line bg-white">{upcoming.map((a) => <li key={a.id} className="p-4"><p className="font-semibold">{a.title}</p><p className="text-sm text-mute">{dayTime(a.scheduledAt)}</p></li>)}</ul></> : null}
        </section>

        <section>
          <h2 className="mb-2">Longest on your lot</h2>
          {oldest.length ? <ul className="divide-y divide-line rounded-lg border border-line bg-white">{oldest.map((v) => <li key={v.id}><Link href={`/dealer/inventory/${v.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-gold-wash"><span className="min-w-0"><span className="block truncate font-semibold">{carName(v)}</span><span className="text-sm text-mute">{STAGE_LABEL[v.inventoryStage]}</span></span><span className="num whitespace-nowrap font-semibold">{Math.floor((Date.now() - new Date(v.createdAt).getTime()) / 86400_000)} days</span></Link></li>)}</ul> : <Empty title="No cars on the lot yet" />}
        </section>

        {looking.length ? <section><h2 className="mb-2">Cars you are looking at</h2><ul className="divide-y divide-line rounded-lg border border-line bg-white">{looking.map((v) => <li key={v.id}><Link href={`/dealer/inventory/${v.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-gold-wash"><span className="min-w-0"><span className="block truncate font-semibold">{carName(v)}</span><span className="num text-sm text-mute">{v.vinAnalyses[0]?.decodedPayload?.deal && !v.vinAnalyses[0].decodedPayload.deal.blockedByRisk ? `Pay up to ${usd(v.vinAnalyses[0].decodedPayload.deal.maxBid)}` : v.vinAnalyses[0] ? 'Problem with the VIN' : 'Not checked'}</span></span><VerdictTag value={v.vinAnalyses[0]?.recommendation} /></Link></li>)}</ul></section> : null}

        {activities.length ? <section><h2 className="mb-2">Recent activity</h2><ul className="grid gap-2 text-mute">{activities.slice(0, 8).map((a) => <li key={a.id} className="flex justify-between gap-4"><span className="min-w-0 break-words">{a.summary}</span><time className="shrink-0 text-sm">{dayTime(a.createdAt)}</time></li>)}</ul></section> : null}
      </div>
    </>
  );
}
