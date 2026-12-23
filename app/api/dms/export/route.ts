import { AppError, handleRouteError } from '@/lib/api/responses';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { loadDms, type DmsData } from '@/lib/server/dms/load-dms';

type Row = Record<string, string | number | null>;

const reports: Record<string, (d: DmsData) => Row[]> = {
  inventory: (d) => d.vehicles.filter((v) => v.inStock).map((v) => ({ Stock: v.stockNumber, VIN: v.vin, Year: v.year, Make: v.make, Model: v.model, Miles: v.mileage, Stage: v.stage, Title: v.titleStatus, Days: v.days, Paid: v.cost, 'Money spent': v.spent, 'Total cost': v.totalCost, Asking: v.askingPrice })),
  sales: (d) => d.sales.filter((s) => s.status === 'COMPLETED').map((s) => ({ Date: s.saleDate, Customer: s.customer, Vehicle: s.vehicle, VIN: s.vin, Type: s.saleType, Price: s.salePrice, 'Doc fee': s.docFee, 'Add-ons': s.addOnTotal, 'Trade allowance': s.trade?.allowance ?? 0, 'Taxable amount': s.taxable, 'Tax rate %': s.taxRate, 'Sales tax': s.taxAmount, 'Title fees': s.titleFees, 'Car cost': s.vehicleCost, Profit: s.profit })),
  loans: (d) => d.loans.map((l) => ({ Customer: l.customer, Phone: l.phone, Vehicle: l.vehicle, Status: l.status, Financed: l.principal, 'APR %': l.apr, Payment: l.paymentAmount, Paid: l.paid, Balance: l.balance, Payoff: l.payoff, 'Past due': l.pastDue, 'Days late': l.daysLate, 'Next due': l.nextDueAt })),
  payments: (d) => d.loans.flatMap((l) => l.payments.map((p) => ({ Date: p.paidAt, Customer: l.customer, Vehicle: l.vehicle, Amount: p.amount, Interest: p.interest, Principal: p.principal, 'Balance after': p.balanceAfter, Method: p.method }))),
  expenses: (d) => [
    ...d.vehicles.flatMap((v) => v.expenses.map((e) => ({ Date: e.spentAt, Kind: 'Car cost', Category: e.category, 'Paid to or note': e.vendor, Vehicle: v.name, VIN: v.vin, Amount: e.amount }))),
    ...d.ledger.map((e) => ({ Date: e.occurredAt, Kind: e.kind === 'INCOME' ? 'Income' : 'Overhead', Category: e.category, 'Paid to or note': e.description, Vehicle: null, VIN: null, Amount: e.amount }))
  ].sort((a, b) => (a.Date < b.Date ? 1 : -1)),
  'profit-and-loss': (d) => d.profitAndLoss.map((m) => ({ Month: m.month, 'Cars sold': m.carsSold, 'Car sales': m.carSales, 'Cost of cars': m.carCosts, 'Service sales': m.service, 'Service costs': m.serviceCosts, 'Loan interest': m.interest, 'Other income': m.otherIncome, Overhead: m.overhead, 'Net profit': m.net, 'Sales tax to pay': m.salesTax, 'Title fees to pay': m.titleFees })),
  customers: (d) => d.customers.map((c) => ({ Name: c.name, Phone: c.phone, Email: c.email, Status: c.lead?.status ?? c.status, Source: c.lead?.source ?? null, 'Interested in': c.lead?.vehicle ?? null, Added: c.createdAt }))
};

function cell(value: string | number | null) {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET(request: Request) {
  try {
    const { session } = await requireRoutePermission('dms.manage');
    const name = new URL(request.url).searchParams.get('report') ?? '';
    const build = Object.prototype.hasOwnProperty.call(reports, name) ? reports[name] : undefined;
    if (!build) throw new AppError('Report not found', 404, 'NOT_FOUND');
    const data = await loadDms(session.organizationId);
    const rows = build(data);
    const headers = rows[0] ? Object.keys(rows[0]) : ['No records yet'];
    const csv = [headers, ...rows.map((row) => headers.map((h) => row[h] ?? null))].map((row) => row.map(cell).join(',')).join('\r\n');
    return new Response(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-${data.today}.csv"`, 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleRouteError(error);
  }
}
