import { AppError, handleRouteError } from '@/lib/api/responses';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { loadDms } from '@/lib/server/dms/load-dms';
import { buildPdf, type PdfBlock } from '@/lib/dms/pdf';
import { dueDate } from '@/lib/dms/math';
import { db } from '@/lib/db/client';

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const day = (s: string | null | undefined) => (s ? `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(0, 4)}` : 'Not set');
const missing = () => new AppError('Document not found', 404, 'NOT_FOUND');

export async function GET(request: Request) {
  try {
    const { session } = await requireRoutePermission('dms.manage');
    const params = new URL(request.url).searchParams;
    const type = params.get('type'), id = params.get('id');
    const d = await loadDms(session.organizationId);
    let title = '', subtitle = `Printed ${day(d.today)}`;
    let blocks: PdfBlock[] = [];

    if (type === 'deal') {
      const s = d.sales.find((x) => x.id === id);
      if (!s) throw missing();
      const car = d.vehicles.find((v) => v.id === s.vehicleId), buyer = d.customers.find((c) => c.id === s.customerId);
      title = 'Deal Summary'; subtitle = `Date: ${day(s.saleDate ?? s.createdAt)}`;
      blocks = [
        { heading: 'Buyer' }, { row: ['Name', s.customer] }, { row: ['Phone', buyer?.phone ?? '-'] }, { row: ['Email', buyer?.email ?? '-'] },
        { heading: 'Vehicle' }, { row: ['Vehicle', s.vehicle] }, { row: ['VIN', s.vin ?? '-'] }, { row: ['Mileage', car?.mileage?.toLocaleString('en-US') ?? '-'] }, { row: ['Color', car?.color ?? '-'] },
        { heading: 'Price' }, { row: ['Vehicle price', usd(s.salePrice)] },
        ...s.addOns.map((a) => ({ row: [a.name, usd(a.price)] as [string, string] })),
        { row: ['Documentary fee', usd(s.docFee)] }, { row: ['Title, registration and state fees', usd(s.titleFees)] }, { row: [`Sales tax (${s.taxRate}% of ${usd(s.taxable)})`, usd(s.taxAmount)] }, { row: ['Total', usd(s.total)], bold: true },
        ...(s.trade ? [{ row: [`Trade-in: ${s.trade.label}${s.trade.vin ? ` (${s.trade.vin})` : ''}`, `-${usd(s.trade.allowance)}`] as [string, string] }, { row: ['Owed on trade-in', usd(s.trade.payoff)] as [string, string] }] : []),
        { row: ['Down payment', `-${usd(s.downPayment)}`] }, { row: [s.terms ? 'Amount to finance' : 'Balance due', usd(s.balance)], bold: true },
        ...(s.terms ? [{ heading: 'Proposed payment terms' }, { row: ['Lender', s.saleType === 'BHPH' ? d.dealer : s.terms.lenderName ?? 'To be decided'] as [string, string] }, { row: ['Rate used', `${s.terms.apr}%`] as [string, string] }, { row: ['Payments', `${s.terms.paymentCount} ${s.terms.frequency.toLowerCase()} payments of ${usd(s.terms.paymentAmount)}`] as [string, string] }, ...(s.terms.firstDueAt ? [{ row: ['First payment', day(s.terms.firstDueAt)] as [string, string] }] : [])] : []),
        { text: ' ' }, { text: 'This is a summary of the deal. It does not replace the state title application, the FTC Buyers Guide, the odometer statement, a retail installment contract, or any other form the law requires.' },
        { signatures: ['Buyer', 'Dealer representative'] }
      ];
    } else if (type === 'receipt') {
      const loan = d.loans.find((l) => l.payments.some((p) => p.id === id)), p = loan?.payments.find((x) => x.id === id);
      if (!loan || !p) throw missing();
      title = 'Payment Receipt'; subtitle = `Paid ${day(p.paidAt)}`;
      blocks = [{ row: ['Customer', loan.customer] }, { row: ['Vehicle', loan.vehicle] }, { row: ['Method', p.method] }, { heading: 'Payment' }, { row: ['Amount received', usd(p.amount)], bold: true }, { row: ['To interest', usd(p.interest)] }, { row: ['To balance', usd(p.principal)] }, { row: ['Balance left', usd(p.balanceAfter)], bold: true }];
    } else if (type === 'schedule') {
      const loan = d.loans.find((l) => l.id === id), row = await db.dealerLoan.findFirst({ where: { id: id ?? '', organizationId: session.organizationId } });
      if (!loan || !row) throw missing();
      title = 'Payment Schedule';
      blocks = [{ row: ['Customer', loan.customer] }, { row: ['Vehicle', loan.vehicle] }, { row: ['Amount financed', usd(loan.principal)] }, { row: ['Rate', `${loan.apr}%`] }, { row: ['Balance today', usd(loan.balance)], bold: true }, { heading: 'Due dates' },
        { table: { headers: ['Payment', 'Due', 'Amount'], rows: Array.from({ length: loan.paymentCount }, (_, i) => [String(i + 1), day(dueDate(row.firstDueAt, loan.frequency, i).toISOString()), usd(loan.paymentAmount)]) } },
        { text: ' ' }, { text: 'Interest is figured daily, so paying late raises the last payment and paying early lowers it. The last payment is the payoff on that day.' }];
    } else if (type === 'repair-order') {
      const o = d.repairOrders.find((x) => x.id === id);
      if (!o) throw missing();
      title = o.status === 'CLOSED' ? 'Repair Invoice' : 'Repair Order'; subtitle = `No. ${o.number}   ${day(o.closedAt ?? o.openedAt)}`;
      blocks = [{ row: ['Customer', o.customer ?? `${d.dealer} (own car)`] }, { row: ['Phone', o.phone ?? '-'] }, { row: ['Vehicle', o.vehicle] }, { heading: 'What the customer said' }, { text: o.complaint }, { heading: 'Work and parts' },
        { table: { headers: ['Description', 'Qty', 'Price', 'Total'], rows: o.lines.map((l) => [l.description, String(l.quantity), usd(l.unitPrice), usd(l.quantity * l.unitPrice)]) } },
        { heading: 'Total' }, { row: ['Labor and outside work', usd(o.labor + o.sublet)] }, { row: ['Parts', usd(o.parts)] }, { row: ['Tax', usd(o.tax)] }, { row: ['Total', usd(o.total)], bold: true }, { signatures: ['Customer'] }];
    } else throw missing();

    const bytes = await buildPdf(d.dealer, title, subtitle, blocks);
    return new Response(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${type}.pdf"`, 'Cache-Control': 'no-store' } });
  } catch (error) {
    return handleRouteError(error);
  }
}
