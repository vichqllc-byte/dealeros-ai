import { db } from '@/lib/db/client';
import { businessToday, todayYmd } from '@/lib/dms/dates';
import { computeDeal, daysBetween, dealProfit, loanStanding, repairOrderTotals, round2, type AddOn, type Frequency } from '@/lib/dms/math';

const n = (v: unknown) => (v == null ? 0 : Number(v));
const ymd = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const name = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`;

/** Everything the DMS screens need, already added up, as plain JSON. */
export async function loadDms(organizationId: string) {
  const where = { organizationId };
  const [organization, vehicleRows, saleRows, customerRows, loanRows, ledgerRows, orderRows, partRows, taskRows] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId } }),
    db.vehicle.findMany({ where, include: { expenses: { orderBy: { spentAt: 'desc' } } }, orderBy: { createdAt: 'desc' } }),
    db.sale.findMany({ where, include: { vehicle: { include: { expenses: true } }, customer: true, tradeIns: true }, orderBy: { createdAt: 'desc' } }),
    db.customer.findMany({ where, include: { leads: { orderBy: { createdAt: 'desc' }, take: 1, include: { vehicle: true } } }, orderBy: { createdAt: 'desc' } }),
    db.dealerLoan.findMany({ where, include: { payments: { orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }] }, sale: { include: { customer: true, vehicle: true } } }, orderBy: { createdAt: 'desc' } }),
    db.ledgerEntry.findMany({ where, orderBy: { occurredAt: 'desc' } }),
    db.repairOrder.findMany({ where, include: { lines: { orderBy: { createdAt: 'asc' } }, customer: true, vehicle: true }, orderBy: { number: 'desc' } }),
    db.part.findMany({ where, orderBy: { name: 'asc' } }),
    db.task.findMany({ where: { ...where, status: 'PENDING' }, include: { customer: true }, orderBy: { dueAt: 'asc' } })
  ]);
  const today = businessToday();
  const carName = (v: { year: number | null; make: string | null; model: string | null; vin: string | null }) => [v.year, v.make, v.model].filter(Boolean).join(' ') || v.vin || 'Car';

  const vehicles = vehicleRows.map((v) => {
    const expenses = v.expenses.map((e) => ({ id: e.id, category: e.category, vendor: e.vendor, amount: n(e.amount), spentAt: ymd(e.spentAt)!, locked: !!e.repairOrderId }));
    const spent = round2(expenses.reduce((t, e) => t + e.amount, 0));
    return {
      id: v.id, name: carName(v), vin: v.vin, stockNumber: v.stockNumber, year: v.year, make: v.make, model: v.model, trim: v.trim, color: v.color, mileage: v.mileage,
      source: v.acquisitionSource, listingUrl: v.listingUrl, cost: v.acquisitionCost == null ? null : n(v.acquisitionCost), spent, totalCost: round2(n(v.acquisitionCost) + spent),
      askingPrice: v.askingPrice == null ? null : n(v.askingPrice), titleStatus: v.titleStatus, stage: v.inventoryStage, status: v.status,
      purchasedAt: ymd(v.purchasedAt), days: daysBetween(v.purchasedAt ?? v.createdAt, today), expenses,
      // Cars only being looked at on the Buying screen are not stock yet.
      inStock: v.status !== 'SOLD' && v.status !== 'PASSED' && (v.purchasedAt != null || v.status === 'PURCHASED' || v.status === 'RECONDITIONING')
    };
  });

  const sales = saleRows.map((s) => {
    const addOns = (Array.isArray(s.addOns) ? s.addOns : []) as unknown as AddOn[];
    const trade = s.tradeIns[0];
    const tradeAllowance = round2(s.tradeIns.reduce((t, x) => t + n(x.appraisedValue), 0));
    const tradePayoff = round2(s.tradeIns.reduce((t, x) => t + n(x.payoffAmount), 0));
    const totals = computeDeal({ salePrice: n(s.salePrice), taxRate: n(s.taxRate), titleFees: n(s.titleFees), docFee: n(s.docFee), addOns, tradeAllowance, tradePayoff, downPayment: n(s.downPayment) });
    const vehicleCost = round2(n(s.vehicle.acquisitionCost) + s.vehicle.expenses.reduce((t, e) => t + n(e.amount), 0));
    return {
      id: s.id, status: s.status, saleType: s.saleType, customer: name(s.customer), customerId: s.customerId, vehicle: carName(s.vehicle), vin: s.vehicle.vin, vehicleId: s.vehicleId,
      saleDate: ymd(s.saleDate), createdAt: ymd(s.createdAt)!, salePrice: n(s.salePrice), taxRate: n(s.taxRate), titleFees: n(s.titleFees), docFee: n(s.docFee), downPayment: n(s.downPayment),
      addOns, trade: trade ? { label: trade.model ?? 'Trade-in', vin: trade.vin, allowance: tradeAllowance, payoff: tradePayoff } : null,
      terms: s.terms as null | { lenderName: string | null; apr: number; paymentCount: number; frequency: Frequency; paymentAmount: number; firstDueAt: string | null; amountFinanced: number },
      ...totals, costKnown: s.vehicle.acquisitionCost != null, vehicleCost, profit: dealProfit({ salePrice: n(s.salePrice), docFee: n(s.docFee), addOnTotal: totals.addOnTotal, addOnCost: totals.addOnCost, vehicleCost })
    };
  });

  const loans = loanRows.map((l) => {
    const paid = round2(l.payments.reduce((t, p) => t + n(p.amount), 0));
    const base = { apr: n(l.apr), frequency: l.frequency as Frequency, paymentCount: l.paymentCount, paymentAmount: n(l.paymentAmount), firstDueAt: l.firstDueAt, balance: n(l.balance), accruedInterest: n(l.accruedInterest), accruedThrough: l.accruedThrough, status: l.status };
    const standing = loanStanding(base, paid, today);
    return {
      id: l.id, saleId: l.saleId, customer: name(l.sale.customer), phone: l.sale.customer.phone, vehicle: carName(l.sale.vehicle), status: l.status, principal: n(l.principal), apr: base.apr, frequency: base.frequency,
      paymentCount: l.paymentCount, paymentAmount: base.paymentAmount, balance: base.balance, paid, payoff: standing.payoff, pastDue: standing.pastDue, daysLate: standing.daysLate, nextDueAt: ymd(standing.nextDueAt),
      payments: l.payments.map((p) => ({ id: p.id, paidAt: ymd(p.paidAt)!, amount: n(p.amount), interest: n(p.interestPortion), principal: n(p.principalPortion), balanceAfter: n(p.balanceAfter), method: p.method }))
    };
  });

  const repairOrders = orderRows.map((o) => {
    const lines = o.lines.map((l) => ({ id: l.id, kind: l.kind, description: l.description, quantity: n(l.quantity), unitPrice: n(l.unitPrice), unitCost: n(l.unitCost) }));
    return {
      id: o.id, number: o.number, status: o.status, complaint: o.complaint, internal: !o.customerId, customer: o.customer ? name(o.customer) : null, phone: o.customer?.phone ?? null,
      vehicle: o.vehicle ? carName(o.vehicle) : o.vehicleLabel ?? 'Car not named', promisedAt: ymd(o.promisedAt), openedAt: ymd(o.createdAt)!, closedAt: ymd(o.closedAt), taxRate: n(o.taxRate), lines, ...repairOrderTotals(lines, o.customerId ? n(o.taxRate) : 0)
    };
  });

  const ledger = ledgerRows.map((e) => ({ id: e.id, kind: e.kind, category: e.category, description: e.description, amount: n(e.amount), occurredAt: ymd(e.occurredAt)! }));

  // ---- Profit and loss by month ----
  const blank = () => ({ carsSold: 0, carSales: 0, carCosts: 0, service: 0, serviceCosts: 0, interest: 0, otherIncome: 0, overhead: 0, salesTax: 0, titleFees: 0, missingCost: 0 });
  const months: Record<string, ReturnType<typeof blank>> = {};
  const month = (d: string) => (months[d.slice(0, 7)] ??= blank());
  for (const s of sales) {
    if (s.status !== 'COMPLETED' || !s.saleDate) continue;
    const m = month(s.saleDate);
    m.carsSold += 1; m.carSales += s.salePrice + s.docFee + s.addOnTotal; m.carCosts += s.vehicleCost + s.addOnCost; m.salesTax += s.taxAmount; m.titleFees += s.titleFees;
    if (!s.costKnown) m.missingCost += 1;
  }
  for (const o of repairOrders) {
    if (o.status !== 'CLOSED' || !o.closedAt || o.internal) continue;
    const m = month(o.closedAt);
    m.service += o.subtotal; m.serviceCosts += o.cost; m.salesTax += o.tax;
  }
  for (const l of loans) for (const p of l.payments) month(p.paidAt).interest += p.interest;
  for (const e of ledger) { if (e.kind === 'INCOME') month(e.occurredAt).otherIncome += e.amount; else month(e.occurredAt).overhead += e.amount; }
  month(todayYmd());
  const profitAndLoss = Object.entries(months).sort(([a], [b]) => (a < b ? 1 : -1)).map(([key, m]) => ({
    month: key, ...(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, round2(v)])) as ReturnType<typeof blank>),
    net: round2(m.carSales - m.carCosts + m.service - m.serviceCosts + m.interest + m.otherIncome - m.overhead)
  }));

  return {
    dealer: organization.name, today: todayYmd(), vehicles, sales, loans, ledger, repairOrders, profitAndLoss,
    customers: customerRows.map((c) => ({ id: c.id, name: name(c), phone: c.phone, email: c.email, notes: c.notes, status: c.status, createdAt: ymd(c.createdAt)!, lead: c.leads[0] ? { id: c.leads[0].id, status: c.leads[0].status as string, source: c.leads[0].source, vehicle: c.leads[0].vehicle ? carName(c.leads[0].vehicle) : null } : null })),
    parts: partRows.map((p) => ({ id: p.id, partNumber: p.partNumber, name: p.name, quantity: p.quantity, reorderAt: p.reorderAt, unitCost: n(p.unitCost), unitPrice: n(p.unitPrice) })),
    tasks: taskRows.map((t) => ({ id: t.id, title: t.title, dueAt: ymd(t.dueAt), customer: t.customer ? name(t.customer) : null, phone: t.customer?.phone ?? null }))
  };
}

export type DmsData = Awaited<ReturnType<typeof loadDms>>;
