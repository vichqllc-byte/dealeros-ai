import { describe, expect, it } from 'vitest';
import { accrue, computeDeal, dealProfit, dueDate, installment, loanStanding, repairOrderTotals } from '@/lib/dms/math';

const d = (s: string) => new Date(`${s}T12:00:00Z`);

describe('DMS money math', () => {
  it('taxes the price after the trade-in and works out the balance', () => {
    const t = computeDeal({ salePrice: 8000, taxRate: 6.25, titleFees: 100, docFee: 150, addOns: [{ name: 'GAP', price: 400, cost: 150 }], tradeAllowance: 2000, tradePayoff: 500, downPayment: 1000 });
    expect(t).toEqual({ addOnTotal: 400, addOnCost: 150, taxable: 6000, taxAmount: 375, total: 9025, tradeEquity: 1500, balance: 6525 });
    expect(dealProfit({ salePrice: 8000, docFee: 150, addOnTotal: 400, addOnCost: 150, vehicleCost: 5200 })).toBe(3200);
  });
  it('never taxes below zero', () => {
    expect(computeDeal({ salePrice: 1000, taxRate: 6.25, titleFees: 0, docFee: 0, addOns: [], tradeAllowance: 3000, tradePayoff: 2500, downPayment: 0 }).taxAmount).toBe(0);
  });
  it('matches a known loan: $10,000 at 6% for 60 months is $193.33', () => {
    expect(installment(10000, 6, 60, 'MONTHLY')).toBe(193.33);
    expect(installment(1200, 0, 12, 'MONTHLY')).toBe(100);
    expect(installment(1000, 0, 3, 'WEEKLY')).toBe(333.34);
  });
  it('keeps monthly due dates on the last day of short months', () => {
    expect(dueDate(d('2027-01-31'), 'MONTHLY', 1)).toEqual(d('2027-02-28'));
    expect(dueDate(d('2027-01-31'), 'MONTHLY', 2)).toEqual(d('2027-03-31'));
    expect(dueDate(d('2027-01-01'), 'BIWEEKLY', 2)).toEqual(d('2027-01-29'));
  });
  it('adds simple daily interest', () => { expect(accrue(3650, 10, 0, d('2027-01-01'), d('2027-01-31'))).toBe(30); });
  const loan = { apr: 0, frequency: 'WEEKLY' as const, paymentCount: 10, paymentAmount: 100, firstDueAt: d('2027-01-08'), balance: 1000, accruedInterest: 0, accruedThrough: d('2027-01-01'), status: 'ACTIVE' };
  it('is not late on the due day, late the day after', () => {
    expect(loanStanding(loan, 0, d('2027-01-08')).pastDue).toBe(0);
    expect(loanStanding(loan, 0, d('2027-01-09'))).toMatchObject({ pastDue: 100, daysLate: 1 });
    expect(loanStanding(loan, 50, d('2027-01-16'))).toMatchObject({ pastDue: 150, daysLate: 8 });
    expect(loanStanding({ ...loan, balance: 800 }, 200, d('2027-01-16'))).toMatchObject({ pastDue: 0, nextDueAt: d('2027-01-22') });
  });
  it('taxes only parts on a repair order', () => {
    expect(repairOrderTotals([{ kind: 'LABOR', quantity: 2, unitPrice: 100, unitCost: 40 }, { kind: 'PART', quantity: 1, unitPrice: 200, unitCost: 120 }], 8.25)).toMatchObject({ labor: 200, parts: 200, tax: 16.5, cost: 200, total: 416.5 });
  });
});
