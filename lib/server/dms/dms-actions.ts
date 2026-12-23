import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '@/lib/db/client';
import { AppError } from '@/lib/api/responses';
import { writeAuditLog } from '@/lib/audit/write-audit-log';
import { writeActivityLog } from '@/lib/activity/write-activity-log';
import { buildDeliveryChecklist } from '@/lib/sales/delivery-checklist';
import { businessDate, businessToday } from '@/lib/dms/dates';
import { accrue, computeDeal, installment, repairOrderTotals, round2, type AddOn, type Frequency } from '@/lib/dms/math';
import { REPAIR_STATUSES, STAGES, TITLE_STATUSES } from '@/lib/dms/constants';

type Tx = Prisma.TransactionClient;
type Ctx = { organizationId: string; tx: Tx };
type Result = { id: string; summary: string };
type Action = { schema: z.ZodTypeAny; run: (ctx: Ctx, input: any) => Promise<Result> };

const id = z.string().min(1, 'Please choose one');
const money = z.number({ invalid_type_error: 'Enter a dollar amount', required_error: 'Enter a dollar amount' }).min(0, 'Cannot be negative').max(9_999_999);
const positive = money.refine((n) => n > 0, 'Must be more than zero');
const optionalMoney = money.default(0);
const text = (max = 200) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max = 200) => z.string().trim().max(max).optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date').refine((v) => !Number.isNaN(businessDate(v).getTime()), 'Pick a real date').transform(businessDate);
const rate = z.number().min(0).max(100).default(0);

const vin = z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'A VIN has 17 letters and numbers (no I, O or Q)');
const vehicleFields = z.object({
  stockNumber: optionalText(30),
  year: z.number().int().min(1900).max(2100).optional(),
  make: optionalText(60),
  model: optionalText(60),
  trim: optionalText(60),
  color: optionalText(40),
  mileage: z.number().int().min(0).max(2_000_000).optional(),
  acquisitionSource: optionalText(80),
  acquisitionCost: money.optional(),
  askingPrice: money.optional(),
  purchasedAt: date.optional(),
  titleStatus: z.enum(TITLE_STATUSES as [string, ...string[]]).optional(),
  inventoryStage: z.enum(STAGES).optional()
});

const bad = (message: string, code = 'DMS_RULE') => new AppError(message, 422, code);
const missing = (what: string) => new AppError(`${what} not found`, 404, 'NOT_FOUND');

async function getVehicle({ tx, organizationId }: Ctx, vehicleId: string) {
  const vehicle = await tx.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
  if (!vehicle) throw missing('Vehicle');
  return vehicle;
}
async function getCustomer({ tx, organizationId }: Ctx, customerId: string) {
  const customer = await tx.customer.findFirst({ where: { id: customerId, organizationId } });
  if (!customer) throw missing('Customer');
  return customer;
}
const label = (v: { year: number | null; make: string | null; model: string | null; vin: string | null }) =>
  [v.year, v.make, v.model].filter(Boolean).join(' ') || v.vin || 'Vehicle';

/** Locks the row so two people (or a double tap) cannot act on it at once. */
async function getLoanLocked({ tx, organizationId }: Ctx, loanId: string) {
  await tx.$queryRaw`SELECT id FROM "DealerLoan" WHERE id = ${loanId} AND "organizationId" = ${organizationId} FOR UPDATE`;
  const loan = await tx.dealerLoan.findFirst({ where: { id: loanId, organizationId }, include: { payments: { orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }] } } });
  if (!loan) throw missing('Loan');
  return loan;
}
async function getSaleLocked({ tx, organizationId }: Ctx, saleId: string) {
  await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${saleId} AND "organizationId" = ${organizationId} FOR UPDATE`;
  const sale = await tx.sale.findFirst({ where: { id: saleId, organizationId }, include: { vehicle: true, customer: true, tradeIns: true, financingApplications: true, loan: { include: { payments: true } } } });
  if (!sale) throw missing('Deal');
  return sale;
}
async function getOpenRepairOrder({ tx, organizationId }: Ctx, repairOrderId: string) {
  await tx.$queryRaw`SELECT id FROM "RepairOrder" WHERE id = ${repairOrderId} AND "organizationId" = ${organizationId} FOR UPDATE`;
  const order = await tx.repairOrder.findFirst({ where: { id: repairOrderId, organizationId }, include: { lines: true, vehicle: true } });
  if (!order) throw missing('Repair order');
  if (order.status === 'CLOSED') throw bad('This repair order is closed.');
  return order;
}

async function assertNotSold(ctx: Ctx, vehicleId: string) {
  await ctx.tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${vehicleId} AND "organizationId" = ${ctx.organizationId} FOR UPDATE`;
  const vehicle = await getVehicle(ctx, vehicleId);
  const sold = await ctx.tx.sale.count({ where: { vehicleId, organizationId: ctx.organizationId, status: 'COMPLETED' } });
  if (sold || vehicle.status === 'SOLD') throw bad('This car is already sold.');
  return vehicle;
}

const deskSchema = z.object({
  vehicleId: id,
  customerId: id,
  saleType: z.enum(['CASH', 'BANK', 'BHPH']),
  salePrice: positive,
  taxRate: rate,
  titleFees: optionalMoney,
  docFee: optionalMoney,
  downPayment: optionalMoney,
  addOns: z.array(z.object({ name: text(80), price: money, cost: optionalMoney })).max(10).default([]),
  tradeAllowance: optionalMoney,
  tradePayoff: optionalMoney,
  tradeVehicle: optionalText(120),
  tradeVin: vin.optional(),
  lenderName: optionalText(),
  apr: z.number().min(0).max(100).default(0),
  paymentCount: z.number().int().min(1, 'At least 1 payment').max(520).optional(),
  frequency: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']).default('MONTHLY'),
  firstDueAt: date.optional()
});

export const dmsActions: Record<string, Action> = {
  'add-vehicle': {
    schema: vehicleFields.extend({ vin }),
    async run({ tx, organizationId }, input) {
      const existing = await tx.vehicle.findFirst({ where: { organizationId, vin: input.vin } });
      if (existing) throw bad('That VIN is already in your inventory.');
      const vehicle = await tx.vehicle.create({ data: { ...input, organizationId, status: 'PURCHASED', purchasedAt: input.purchasedAt ?? businessToday() } });
      return { id: vehicle.id, summary: `${label(vehicle)} added to inventory` };
    }
  },
  'update-vehicle': {
    schema: vehicleFields.extend({ id }),
    async run(ctx, { id: vehicleId, ...input }) {
      const before = await getVehicle(ctx, vehicleId);
      if (before.inventoryStage === 'SOLD') delete input.inventoryStage;
      const vehicle = await ctx.tx.vehicle.update({ where: { id: vehicleId }, data: input });
      if (input.askingPrice && Number(before.askingPrice ?? 0) !== input.askingPrice) {
        await ctx.tx.priceRecord.create({ data: { organizationId: ctx.organizationId, vehicleId, price: input.askingPrice, reason: 'Set in DMS' } });
      }
      return { id: vehicle.id, summary: `${label(vehicle)} updated` };
    }
  },
  'buy-vehicle': {
    schema: z.object({ id, acquisitionCost: positive, purchasedAt: date }),
    async run(ctx, input) {
      const vehicle = await assertNotSold(ctx, input.id);
      await ctx.tx.vehicle.update({ where: { id: vehicle.id }, data: { status: 'PURCHASED', acquisitionCost: input.acquisitionCost, purchasedAt: input.purchasedAt } });
      return { id: vehicle.id, summary: `${label(vehicle)} moved into stock` };
    }
  },
  'add-expense': {
    schema: z.object({ vehicleId: id, category: text(60), vendor: optionalText(), amount: positive, spentAt: date }),
    async run(ctx, input) {
      const vehicle = await getVehicle(ctx, input.vehicleId);
      const expense = await ctx.tx.vehicleExpense.create({ data: { ...input, organizationId: ctx.organizationId } });
      return { id: expense.id, summary: `$${input.amount.toFixed(2)} ${input.category} added to ${label(vehicle)}` };
    }
  },
  'delete-expense': {
    schema: z.object({ id }),
    async run({ tx, organizationId }, input) {
      const expense = await tx.vehicleExpense.findFirst({ where: { id: input.id, organizationId } });
      if (!expense) throw missing('Cost');
      if (expense.repairOrderId) throw bad('This cost came from a closed repair order, so it cannot be removed here.');
      await tx.vehicleExpense.delete({ where: { id: expense.id } });
      return { id: expense.id, summary: `Removed $${Number(expense.amount).toFixed(2)} ${expense.category}` };
    }
  },
  'add-customer': {
    schema: z.object({ firstName: text(100), lastName: text(100), phone: optionalText(30), email: z.string().trim().email('Check the email address').optional(), notes: optionalText(2000), source: optionalText(100), vehicleId: z.string().optional() }),
    async run(ctx, { source, vehicleId, ...input }) {
      if (vehicleId) await getVehicle(ctx, vehicleId);
      const customer = await ctx.tx.customer.create({ data: { ...input, organizationId: ctx.organizationId } });
      await ctx.tx.lead.create({ data: { organizationId: ctx.organizationId, customerId: customer.id, vehicleId, source } });
      return { id: customer.id, summary: `${customer.firstName} ${customer.lastName} added` };
    }
  },
  'update-lead': {
    schema: z.object({ id, status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'NEGOTIATING', 'WON', 'LOST']) }),
    async run({ tx, organizationId }, input) {
      const lead = await tx.lead.findFirst({ where: { id: input.id, organizationId } });
      if (!lead) throw missing('Lead');
      await tx.lead.update({ where: { id: lead.id }, data: { status: input.status } });
      return { id: lead.id, summary: `Lead moved to ${input.status.toLowerCase()}` };
    }
  },
  'add-task': {
    schema: z.object({ title: text(), dueAt: date, customerId: z.string().optional() }),
    async run(ctx, input) {
      if (input.customerId) await getCustomer(ctx, input.customerId);
      const task = await ctx.tx.task.create({ data: { ...input, organizationId: ctx.organizationId } });
      return { id: task.id, summary: `Follow-up saved: ${task.title}` };
    }
  },
  'finish-task': {
    schema: z.object({ id }),
    async run({ tx, organizationId }, input) {
      const { count } = await tx.task.updateMany({ where: { id: input.id, organizationId }, data: { status: 'COMPLETED' } });
      if (!count) throw missing('Follow-up');
      return { id: input.id, summary: 'Follow-up done' };
    }
  },
  desk: {
    schema: deskSchema,
    async run(ctx, input: z.infer<typeof deskSchema>) {
      const vehicle = await assertNotSold(ctx, input.vehicleId);
      const customer = await getCustomer(ctx, input.customerId);
      const totals = computeDeal(input);
      if (input.tradePayoff > 0 && !input.tradeAllowance) throw bad('Enter what you are allowing for the trade-in.');
      if (totals.balance < 0) throw bad('Down payment and trade-in are more than the total. Lower one of them.');
      const financed = input.saleType !== 'CASH';
      if (financed && totals.balance <= 0) throw bad('Nothing is left to finance. Choose Cash.');
      if (financed && !input.paymentCount) throw bad('Enter the number of payments.');
      if (input.saleType === 'BHPH' && !input.firstDueAt) throw bad('Pick the first payment date.');
      const frequency: Frequency = input.saleType === 'BHPH' ? input.frequency : 'MONTHLY';
      const payment = financed ? installment(totals.balance, input.apr, input.paymentCount!, frequency) : 0;

      const sale = await ctx.tx.sale.create({
        data: {
          organizationId: ctx.organizationId, vehicleId: vehicle.id, customerId: customer.id,
          salePrice: input.salePrice, saleType: input.saleType, taxRate: input.taxRate, taxAmount: totals.taxAmount,
          titleFees: input.titleFees, docFee: input.docFee, downPayment: input.downPayment, addOns: input.addOns as object[],
          terms: financed ? { lenderName: input.lenderName ?? null, apr: input.apr, paymentCount: input.paymentCount, frequency, paymentAmount: payment, firstDueAt: input.firstDueAt?.toISOString() ?? null, amountFinanced: totals.balance } : undefined,
          deliveryChecklist: buildDeliveryChecklist() as object[]
        }
      });
      if (input.tradeAllowance > 0) {
        await ctx.tx.tradeInVehicle.create({ data: { saleId: sale.id, vin: input.tradeVin, model: input.tradeVehicle || 'Trade-in', appraisedValue: input.tradeAllowance, payoffAmount: input.tradePayoff } });
      }
      if (input.saleType === 'BANK') {
        await ctx.tx.financingApplication.create({ data: { saleId: sale.id, lenderName: input.lenderName, principal: totals.balance, apr: input.apr, termMonths: input.paymentCount! } });
      }
      return { id: sale.id, summary: `Deal written: ${customer.firstName} ${customer.lastName}, ${label(vehicle)}` };
    }
  },
  'complete-sale': {
    schema: z.object({ id, saleDate: date }),
    async run(ctx, input) {
      const sale = await getSaleLocked(ctx, input.id);
      if (sale.status !== 'PENDING') throw bad('This deal is not open any more.');
      await assertNotSold(ctx, sale.vehicleId);
      const terms = sale.terms as null | { apr: number; paymentCount: number; frequency: Frequency; paymentAmount: number; firstDueAt: string | null; amountFinanced: number };

      await ctx.tx.sale.update({ where: { id: sale.id }, data: { status: 'COMPLETED', saleDate: input.saleDate } });
      await ctx.tx.vehicle.update({ where: { id: sale.vehicleId }, data: { status: 'SOLD', inventoryStage: 'SOLD' } });
      await ctx.tx.customer.update({ where: { id: sale.customerId }, data: { status: 'WON' } });
      await ctx.tx.lead.updateMany({ where: { customerId: sale.customerId, organizationId: ctx.organizationId, status: { notIn: ['WON', 'LOST'] } }, data: { status: 'WON' } });
      if (sale.saleType === 'BHPH' && terms?.firstDueAt) {
        const firstDueAt = new Date(terms.firstDueAt);
        if (firstDueAt < input.saleDate) throw bad('The first payment date is before the sale date. Cancel this deal and write it again with the right dates.');
        await ctx.tx.dealerLoan.create({
          data: { organizationId: ctx.organizationId, saleId: sale.id, principal: terms.amountFinanced, balance: terms.amountFinanced, apr: terms.apr, frequency: terms.frequency, paymentCount: terms.paymentCount, paymentAmount: terms.paymentAmount, firstDueAt, accruedThrough: input.saleDate }
        });
      }
      // A trade-in with a VIN goes straight into inventory at what was allowed for it.
      for (const trade of sale.tradeIns) {
        if (!trade.vin) continue;
        const exists = await ctx.tx.vehicle.findFirst({ where: { organizationId: ctx.organizationId, vin: trade.vin } });
        if (exists) continue;
        await ctx.tx.vehicle.create({ data: { organizationId: ctx.organizationId, vin: trade.vin, model: trade.model, status: 'PURCHASED', acquisitionCost: trade.appraisedValue, acquisitionSource: 'Trade-in', purchasedAt: input.saleDate } });
      }
      return { id: sale.id, summary: `${label(sale.vehicle)} sold to ${sale.customer.firstName} ${sale.customer.lastName}` };
    }
  },
  'cancel-sale': {
    schema: z.object({ id }),
    async run(ctx, input) {
      const sale = await getSaleLocked(ctx, input.id);
      if (sale.status === 'CANCELLED') throw bad('This deal is already cancelled.');
      if (sale.loan) {
        if (sale.loan.payments.length) throw bad('This customer has already made loan payments, so the deal cannot be cancelled here.');
        await ctx.tx.dealerLoan.delete({ where: { id: sale.loan.id } });
      }
      const wasSold = sale.status === 'COMPLETED';
      await ctx.tx.sale.update({ where: { id: sale.id }, data: { status: 'CANCELLED' } });
      if (wasSold) {
        await ctx.tx.vehicle.update({ where: { id: sale.vehicleId }, data: { status: 'PURCHASED', inventoryStage: 'PUBLISHING' } });
        await ctx.tx.customer.update({ where: { id: sale.customerId }, data: { status: 'ACTIVE' } });
      }
      const tradeNote = wasSold && sale.tradeIns.some((t) => t.vin) ? ' The trade-in is still in your inventory; remove it if you gave it back.' : '';
      return { id: sale.id, summary: `Deal cancelled for ${label(sale.vehicle)}.${tradeNote}` };
    }
  },
  'take-payment': {
    schema: z.object({ loanId: id, amount: positive, paidAt: date, method: text(40) }),
    async run(ctx, input) {
      const loan = await getLoanLocked(ctx, input.loanId);
      if (loan.status !== 'ACTIVE') throw bad('This loan is closed.');
      if (input.paidAt < loan.accruedThrough) throw bad('That date is before the last payment (or the sale). Use a later date.');
      if (input.paidAt > businessToday()) throw bad('The payment date is in the future.');
      const balance = Number(loan.balance);
      const interest = accrue(balance, Number(loan.apr), Number(loan.accruedInterest), loan.accruedThrough, input.paidAt);
      const payoff = round2(balance + interest);
      if (input.amount > payoff) throw bad(`That is more than the payoff. The payoff on that date is $${payoff.toFixed(2)}.`);
      const interestPortion = round2(Math.min(input.amount, interest));
      const principalPortion = round2(input.amount - interestPortion);
      const balanceAfter = round2(balance - principalPortion);
      const accruedInterest = round2(interest - interestPortion);
      const payment = await ctx.tx.loanPayment.create({
        data: { loanId: loan.id, amount: input.amount, interestPortion, principalPortion, balanceAfter, method: input.method, paidAt: input.paidAt, priorAccrued: loan.accruedInterest, priorAccruedThrough: loan.accruedThrough }
      });
      const paidOff = balanceAfter === 0 && accruedInterest === 0;
      await ctx.tx.dealerLoan.update({ where: { id: loan.id }, data: { balance: balanceAfter, accruedInterest, accruedThrough: input.paidAt, status: paidOff ? 'PAID' : 'ACTIVE' } });
      return { id: payment.id, summary: `Payment of $${input.amount.toFixed(2)} saved.${paidOff ? ' Loan paid off.' : ` Balance $${balanceAfter.toFixed(2)}.`}` };
    }
  },
  'undo-payment': {
    schema: z.object({ loanId: id }),
    async run(ctx, input) {
      const loan = await getLoanLocked(ctx, input.loanId);
      const last = loan.payments[0];
      if (!last) throw bad('There is no payment to undo.');
      if (loan.status === 'REPOSSESSED') throw bad('This loan is closed.');
      await ctx.tx.loanPayment.delete({ where: { id: last.id } });
      await ctx.tx.dealerLoan.update({
        where: { id: loan.id },
        data: { balance: round2(Number(last.balanceAfter) + Number(last.principalPortion)), accruedInterest: last.priorAccrued, accruedThrough: last.priorAccruedThrough, status: 'ACTIVE' }
      });
      return { id: last.id, summary: `Payment of $${Number(last.amount).toFixed(2)} removed` };
    }
  },
  'open-repair-order': {
    schema: z.object({ customerId: z.string().optional(), vehicleId: z.string().optional(), vehicleLabel: optionalText(120), complaint: text(1000), promisedAt: date.optional(), taxRate: rate }),
    async run(ctx, input) {
      if (!input.customerId && !input.vehicleId) throw bad('Choose a customer, or one of your own cars.');
      if (input.customerId) await getCustomer(ctx, input.customerId);
      if (input.vehicleId) await getVehicle(ctx, input.vehicleId);
      await ctx.tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${ctx.organizationId} FOR UPDATE`;
      const last = await ctx.tx.repairOrder.aggregate({ where: { organizationId: ctx.organizationId }, _max: { number: true } });
      const order = await ctx.tx.repairOrder.create({ data: { ...input, organizationId: ctx.organizationId, number: (last._max.number ?? 1000) + 1 } });
      return { id: order.id, summary: `Repair order ${order.number} opened` };
    }
  },
  'add-repair-line': {
    schema: z.object({ repairOrderId: id, kind: z.enum(['LABOR', 'PART', 'SUBLET']), partId: z.string().optional(), description: optionalText(), quantity: z.number().positive('Must be more than zero').max(9999), unitPrice: money.optional(), unitCost: money.optional() }),
    async run(ctx, input) {
      const order = await getOpenRepairOrder(ctx, input.repairOrderId);
      let { description, unitPrice, unitCost } = input;
      if (input.partId) {
        if (input.kind !== 'PART') throw bad('Choose Part as the type to use a part from stock.');
        if (!Number.isInteger(input.quantity)) throw bad('Use a whole number for parts from stock.');
        const part = await ctx.tx.part.findFirst({ where: { id: input.partId, organizationId: ctx.organizationId } });
        if (!part) throw missing('Part');
        const { count } = await ctx.tx.part.updateMany({ where: { id: part.id, quantity: { gte: input.quantity } }, data: { quantity: { decrement: input.quantity } } });
        if (!count) throw bad(`Only ${part.quantity} of ${part.name} in stock.`);
        description ||= part.name;
        unitPrice ??= Number(part.unitPrice);
        unitCost ??= Number(part.unitCost);
      }
      if (!description) throw bad('Describe the work or part.');
      if (unitPrice == null) throw bad('Enter the price.');
      const line = await ctx.tx.repairOrderLine.create({ data: { repairOrderId: order.id, kind: input.kind, description, quantity: input.quantity, unitPrice, unitCost: unitCost ?? 0, partId: input.partId } });
      return { id: line.id, summary: `${description} added to repair order ${order.number}` };
    }
  },
  'remove-repair-line': {
    schema: z.object({ repairOrderId: id, lineId: id }),
    async run(ctx, input) {
      const order = await getOpenRepairOrder(ctx, input.repairOrderId);
      const line = order.lines.find((l) => l.id === input.lineId);
      if (!line) throw missing('Line');
      await ctx.tx.repairOrderLine.delete({ where: { id: line.id } });
      if (line.partId) await ctx.tx.part.updateMany({ where: { id: line.partId, organizationId: ctx.organizationId }, data: { quantity: { increment: Number(line.quantity) } } });
      return { id: line.id, summary: `${line.description} removed` };
    }
  },
  'set-repair-status': {
    schema: z.object({ id, status: z.enum(REPAIR_STATUSES) }),
    async run(ctx, input) {
      const order = await getOpenRepairOrder(ctx, input.id);
      await ctx.tx.repairOrder.update({ where: { id: order.id }, data: { status: input.status } });
      return { id: order.id, summary: `Repair order ${order.number}: ${input.status.toLowerCase().replace('_', ' ')}` };
    }
  },
  'close-repair-order': {
    schema: z.object({ id, closedAt: date }),
    async run(ctx, input) {
      const order = await getOpenRepairOrder(ctx, input.id);
      if (!order.lines.length) throw bad('Add at least one line of labor or parts first.');
      const lines = order.lines.map((l) => ({ kind: l.kind, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), unitCost: Number(l.unitCost) }));
      await ctx.tx.repairOrder.update({ where: { id: order.id }, data: { status: 'CLOSED', closedAt: input.closedAt } });
      // Work on your own car (no customer) becomes part of what that car cost you.
      const internal = !order.customerId && order.vehicleId;
      if (internal) {
        const amount = repairOrderTotals(lines, 0).cost;
        if (amount > 0) await ctx.tx.vehicleExpense.create({ data: { organizationId: ctx.organizationId, vehicleId: order.vehicleId!, repairOrderId: order.id, category: 'Mechanic', vendor: `Repair order ${order.number}`, amount, spentAt: input.closedAt } });
      }
      return { id: order.id, summary: internal ? `Repair order ${order.number} closed and added to the car's cost` : `Repair order ${order.number} closed as paid` };
    }
  },
  'add-part': {
    schema: z.object({ partNumber: text(60), name: text(120), quantity: z.number().int('Use a whole number').min(0).max(100000), reorderAt: z.number().int().min(0).max(100000).default(0), unitCost: optionalMoney, unitPrice: optionalMoney }),
    async run({ tx, organizationId }, input) {
      const existing = await tx.part.findFirst({ where: { organizationId, partNumber: input.partNumber } });
      if (existing) throw bad('That part number is already saved. Change its count in the list.');
      const part = await tx.part.create({ data: { ...input, organizationId } });
      return { id: part.id, summary: `${part.name} added to parts` };
    }
  },
  'set-part-count': {
    schema: z.object({ id, quantity: z.number().int('Use a whole number').min(0).max(100000) }),
    async run({ tx, organizationId }, input) {
      const { count } = await tx.part.updateMany({ where: { id: input.id, organizationId }, data: { quantity: input.quantity } });
      if (!count) throw missing('Part');
      return { id: input.id, summary: 'Part count updated' };
    }
  },
  'add-ledger-entry': {
    schema: z.object({ kind: z.enum(['EXPENSE', 'INCOME']), category: text(60), description: optionalText(), amount: positive, occurredAt: date }),
    async run({ tx, organizationId }, input) {
      const entry = await tx.ledgerEntry.create({ data: { ...input, organizationId } });
      return { id: entry.id, summary: `${input.category}: $${input.amount.toFixed(2)} saved` };
    }
  },
  'delete-ledger-entry': {
    schema: z.object({ id }),
    async run({ tx, organizationId }, input) {
      const { count } = await tx.ledgerEntry.deleteMany({ where: { id: input.id, organizationId } });
      if (!count) throw missing('Entry');
      return { id: input.id, summary: 'Entry removed' };
    }
  }
};

export async function runDmsAction(organizationId: string, actorUserId: string, name: string, payload: unknown) {
  const action = Object.prototype.hasOwnProperty.call(dmsActions, name) ? dmsActions[name] : undefined;
  if (!action) throw missing('Action');
  const input = action.schema.parse(payload);
  const result = await db.$transaction((tx) => action.run({ tx, organizationId }, input));
  await writeAuditLog({ organizationId, actorUserId, action: name, entityType: 'dms', entityId: result.id, afterState: input });
  await writeActivityLog({ organizationId, actorUserId, entityType: 'dms', entityId: result.id, type: `dms.${name}`, summary: result.summary });
  return result;
}

