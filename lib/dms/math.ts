/** Money rules for the DMS. Pure functions, shared by the browser (live
 * totals on the desk) and the server (what is actually saved). */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type AddOn = { name: string; price: number; cost: number };
export type Frequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export const PERIODS: Record<Frequency, number> = { WEEKLY: 52, BIWEEKLY: 26, MONTHLY: 12 };

export type DealInput = {
  salePrice: number;
  taxRate: number;
  titleFees: number;
  docFee: number;
  addOns: AddOn[];
  tradeAllowance: number;
  tradePayoff: number;
  downPayment: number;
};

/** Sales tax is charged on the price after the trade-in allowance. */
export function computeDeal(input: DealInput) {
  const addOnTotal = round2(input.addOns.reduce((sum, a) => sum + a.price, 0));
  const addOnCost = round2(input.addOns.reduce((sum, a) => sum + a.cost, 0));
  const taxable = round2(Math.max(0, input.salePrice - input.tradeAllowance));
  const taxAmount = round2((taxable * input.taxRate) / 100);
  const total = round2(input.salePrice + addOnTotal + input.docFee + input.titleFees + taxAmount);
  const tradeEquity = round2(input.tradeAllowance - input.tradePayoff);
  const balance = round2(total - tradeEquity - input.downPayment);
  return { addOnTotal, addOnCost, taxable, taxAmount, total, tradeEquity, balance };
}

export function dealProfit(input: { salePrice: number; docFee: number; addOnTotal: number; addOnCost: number; vehicleCost: number }) {
  return round2(input.salePrice + input.docFee + input.addOnTotal - input.addOnCost - input.vehicleCost);
}

export function installment(principal: number, apr: number, count: number, frequency: Frequency) {
  if (count <= 0) return 0;
  const rate = apr / 100 / PERIODS[frequency];
  // Round up to the cent so the schedule never ends with money still owed.
  const raw = rate === 0 ? principal / count : (principal * rate) / (1 - Math.pow(1 + rate, -count));
  return Math.ceil(raw * 100 - 1e-6) / 100;
}

const DAY = 86_400_000;
export const daysBetween = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / DAY));

export function dueDate(first: Date, frequency: Frequency, index: number) {
  if (frequency !== 'MONTHLY') return new Date(first.getTime() + index * (frequency === 'WEEKLY' ? 7 : 14) * DAY);
  const month = first.getUTCMonth() + index;
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), month, Math.min(first.getUTCDate(), lastDay), 12));
}

/** Simple daily interest on the unpaid balance. */
export function accrue(balance: number, apr: number, accrued: number, from: Date, to: Date) {
  return round2(accrued + (balance * apr) / 100 / 365 * daysBetween(from, to));
}

export type LoanLike = {
  apr: number; frequency: Frequency; paymentCount: number; paymentAmount: number; firstDueAt: Date;
  balance: number; accruedInterest: number; accruedThrough: Date; status: string;
};

export function loanStanding(loan: LoanLike, paidTotal: number, today: Date) {
  const interest = accrue(loan.balance, loan.apr, loan.accruedInterest, loan.accruedThrough, today);
  const payoff = round2(loan.balance + interest);
  if (loan.status !== 'ACTIVE' || loan.balance <= 0) return { interest, payoff, pastDue: 0, daysLate: 0, nextDueAt: null as Date | null };
  let due = 0;
  while (due < loan.paymentCount && dueDate(loan.firstDueAt, loan.frequency, due).getTime() < today.getTime() - DAY / 2) due++;
  const covered = Math.floor((paidTotal + 0.005) / loan.paymentAmount);
  const pastDue = round2(Math.min(payoff, Math.max(0, due * loan.paymentAmount - paidTotal)));
  const nextIndex = Math.min(covered, loan.paymentCount - 1);
  const nextDueAt = dueDate(loan.firstDueAt, loan.frequency, nextIndex);
  return { interest, payoff, pastDue, daysLate: pastDue > 0 ? daysBetween(nextDueAt, today) : 0, nextDueAt };
}

export function repairOrderTotals(lines: Array<{ kind: string; quantity: number; unitPrice: number; unitCost: number }>, taxRate: number) {
  const sum = (kind: string) => round2(lines.filter((l) => l.kind === kind).reduce((t, l) => t + l.quantity * l.unitPrice, 0));
  const labor = sum('LABOR');
  const parts = sum('PART');
  const sublet = sum('SUBLET');
  const cost = round2(lines.reduce((t, l) => t + l.quantity * l.unitCost, 0));
  const tax = round2((parts * taxRate) / 100);
  return { labor, parts, sublet, tax, cost, subtotal: round2(labor + parts + sublet), total: round2(labor + parts + sublet + tax) };
}
