import { describe, expect, it } from 'vitest';
import { evaluateDeal } from '@/lib/acquisition/deal-math';

const base = { resalePrice: 4500, repairCost: 500, transportCost: 200, auctionFees: 300, targetRoi: 0.5 };

describe('evaluateDeal', () => {
  it('returns exactly the target ROI when paying the max bid', () => {
    const { maxBid } = evaluateDeal(base);
    expect(maxBid).toBe(2000); // 4500 / 1.5 = 3000 all-in, less 1000 of costs
    const atMax = evaluateDeal({ ...base, price: maxBid });
    expect(atMax).toMatchObject({ verdict: 'BUY', totalCost: 3000, profit: 1500, roi: 0.5 });
  });

  it('says the price is too high when it is profitable but misses the target', () => {
    expect(evaluateDeal({ ...base, price: 2001 }).verdict).toBe('NEGOTIATE');
  });

  it('passes on a loss', () => {
    expect(evaluateDeal({ ...base, price: 3600 })).toMatchObject({ verdict: 'PASS', profit: -100 });
  });

  it('honours the buying limit even when the return allows more', () => {
    expect(evaluateDeal({ ...base, resalePrice: 9000, maxPurchasePrice: 2000, price: 2500 })).toMatchObject({ maxBid: 2000, verdict: 'NEGOTIATE' });
  });

  it('never recommends a high-risk VIN', () => {
    expect(evaluateDeal({ ...base, price: 100, riskLevel: 'High' }).verdict).toBe('PASS');
    expect(evaluateDeal({ ...base, riskLevel: 'High' }).verdict).toBe('PASS');
  });

  it('gives a ceiling but no verdict without a price, and never bids below zero', () => {
    expect(evaluateDeal(base)).toMatchObject({ verdict: 'WAIT', maxBid: 2000, profit: null });
    expect(evaluateDeal({ ...base, repairCost: 5000, price: 1 })).toMatchObject({ maxBid: 0, verdict: 'PASS' });
  });
});
