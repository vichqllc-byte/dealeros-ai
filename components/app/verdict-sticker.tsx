import { usd } from '@/lib/format';

export type Deal = {
  verdict: 'BUY' | 'NEGOTIATE' | 'WAIT' | 'PASS';
  maxBid: number; extraCosts: number; totalCost: number | null; profit: number | null; roi: number | null;
  targetRoi: number; resalePrice: number; price: number | null; reasons: string[];
  transportCost: number; auctionFees: number; repairCost: number; resaleIsEstimate: boolean; blockedByRisk?: boolean;
  runAndDrive: boolean | null; insuranceSeller: boolean | null;
};

const HEAD: Record<Deal['verdict'], { text: string; bar: string }> = {
  BUY: { text: 'Buy it', bar: 'bg-go text-white' },
  NEGOTIATE: { text: 'Price is too high', bar: 'bg-gold text-ink' },
  WAIT: { text: 'Here is your ceiling', bar: 'bg-gold text-ink' },
  PASS: { text: 'Pass', bar: 'bg-stop text-white' }
};

/** Laid out like the price sticker on a car window: verdict, one big number, then the sums behind it. */
export function VerdictSticker({ deal }: { deal: Deal }) {
  const head = HEAD[deal.verdict];
  const rows: Array<[string, string]> = [
    ['Resale price', `${usd(deal.resalePrice)}${deal.resaleIsEstimate ? ' (rough estimate)' : ''}`],
    ['Repairs', usd(-deal.repairCost)],
    ['Transport', usd(-deal.transportCost)],
    ['Auction fees', usd(-deal.auctionFees)]
  ];
  if (deal.price != null) rows.push(['Price you would pay', usd(-deal.price)]);

  return (
    <section aria-label="Result" aria-live="polite" className="overflow-hidden rounded-lg bg-ink text-white">
      <p className={`px-5 py-2.5 text-lg font-bold ${head.bar}`}>{head.text}</p>
      <div className="p-5">
        <p className="text-sm text-[#a9adb5]">{deal.blockedByRisk ? 'Only if the VIN problem is cleared up' : 'Most you should pay'}</p>
        <p className={`num text-[56px] font-extrabold leading-none ${deal.blockedByRisk ? 'text-[#a9adb5]' : 'text-gold'}`} style={{ fontStretch: '88%' }}>{usd(deal.maxBid)}</p>
        <dl className="num mt-5 grid gap-1.5 border-t border-[#33363c] pt-4 text-[15px]">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-[#c9ccd1]">{label}</dt><dd>{value}</dd></div>)}
          {deal.profit != null ? (
            <div className="mt-1 flex justify-between gap-4 border-t border-[#33363c] pt-2.5 text-lg font-bold"><dt>{deal.profit < 0 ? 'You lose' : 'You make'}</dt><dd>{usd(Math.abs(deal.profit))} <span className="text-gold">({Math.round((deal.roi ?? 0) * 100)}%)</span></dd></div>
          ) : null}
        </dl>
        <ul className="mt-4 grid gap-2 text-[15px] text-[#c9ccd1]">{deal.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        {deal.resaleIsEstimate ? <p className="mt-4 rounded-md bg-coal px-3 py-2 text-[15px] text-gold">The resale price is a rough guess from age and mileage. Look up the same car on Facebook Marketplace, enter that price, and check again before you bid.</p> : null}
      </div>
    </section>
  );
}
