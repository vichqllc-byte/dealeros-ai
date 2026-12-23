import type { RiskLevel } from '@/lib/vin-intelligence/types';

export type DealVerdict = 'BUY' | 'NEGOTIATE' | 'WAIT' | 'PASS';

export type DealInput = {
  /** What the dealer expects to resell the vehicle for. */
  resalePrice: number;
  /** Current bid / asking price. Omit to only compute the bid ceiling. */
  price?: number;
  repairCost?: number;
  transportCost?: number;
  auctionFees?: number;
  /** 0.5 = the dealer wants to make at least 50% on everything spent. */
  targetRoi: number;
  /** Dealer's hard cap on what they will pay for any one vehicle. */
  maxPurchasePrice?: number | null;
  riskLevel?: RiskLevel;
};

export type DealResult = {
  verdict: DealVerdict;
  maxBid: number;
  extraCosts: number;
  totalCost: number | null;
  profit: number | null;
  roi: number | null;
  targetRoi: number;
  resalePrice: number;
  price: number | null;
  reasons: string[];
  /** The VIN itself looks wrong, so maxBid is not advice. */
  blockedByRisk: boolean;
};

const usd = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

/**
 * The buy/pass decision. Works backwards from resale price: the most you
 * can pay is whatever leaves the target return after repairs, transport
 * and fees. ROI is profit divided by every dollar spent on the vehicle.
 */
export function evaluateDeal(input: DealInput): DealResult {
  const extraCosts = (input.repairCost ?? 0) + (input.transportCost ?? 0) + (input.auctionFees ?? 0);
  const roiCeiling = Math.floor(input.resalePrice / (1 + input.targetRoi) - extraCosts);
  const cap = input.maxPurchasePrice ?? null;
  const capped = cap != null && cap < roiCeiling;
  const maxBid = Math.max(0, capped ? cap : roiCeiling);
  const targetLabel = `${Math.round(input.targetRoi * 100)}%`;

  const reasons = [
    capped
      ? `Your ${usd(cap)} buying limit sets the ceiling. The ${targetLabel} return target alone would allow ${usd(roiCeiling)}.`
      : `${usd(input.resalePrice)} resale, less ${usd(extraCosts)} in repairs, transport and fees, leaves ${usd(maxBid)} as the most you can pay and still make ${targetLabel}.`
  ];

  const base = { maxBid, extraCosts, targetRoi: input.targetRoi, resalePrice: input.resalePrice, blockedByRisk: input.riskLevel === 'High' };

  if (input.price == null) {
    if (input.riskLevel === 'High') reasons.push('This VIN has serious warning signs. Check them before bidding.');
    return { ...base, verdict: maxBid > 0 && input.riskLevel !== 'High' ? 'WAIT' : 'PASS', totalCost: null, profit: null, roi: null, price: null, reasons };
  }

  const totalCost = input.price + extraCosts;
  const profit = Math.round(input.resalePrice - totalCost);
  const roi = totalCost > 0 ? Number((profit / totalCost).toFixed(3)) : 0;

  let verdict: DealVerdict;
  if (input.riskLevel === 'High') {
    verdict = 'PASS';
    reasons.push('This VIN has serious warning signs, so the numbers do not matter until those are cleared.');
  } else if (maxBid > 0 && input.price <= maxBid) {
    verdict = 'BUY';
    reasons.push(`At ${usd(input.price)} you are ${usd(maxBid - input.price)} under your ceiling.`);
  } else if (maxBid > 0 && profit > 0) {
    verdict = 'NEGOTIATE';
    reasons.push(`At ${usd(input.price)} you are ${usd(input.price - maxBid)} over your ceiling. Only buy at ${usd(maxBid)} or less.`);
  } else {
    verdict = 'PASS';
    reasons.push(profit <= 0 ? `You would lose ${usd(Math.abs(profit))} at this price.` : 'Costs leave no room for a bid that meets your target.');
  }

  return { ...base, verdict, totalCost, profit, roi, price: input.price, reasons };
}
