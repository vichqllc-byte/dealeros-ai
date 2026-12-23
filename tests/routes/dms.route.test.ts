import { beforeEach, describe, expect, it } from 'vitest';
import { testDb, jsonBody, jsonRequest, resetAuth, useSession, ensureTestDatabase } from '../setup/route-test-helpers';
import { authMocks } from '../../lib/test/auth-mocks';
import { hashPassword } from '@/lib/security/password';
import { POST } from '../../app/api/dms/actions/[action]/route';
import { loadDms } from '@/lib/server/dms/load-dms';
import { todayYmd } from '@/lib/dms/dates';
import { deleteVehicleForOrg } from '@/lib/server/vehicle-service';

const run = (await ensureTestDatabase()) ? describe : describe.skip;
const today = todayYmd();
const daysAgo = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
async function act(action: string, body: unknown, status = 200) {
  const res = await POST(jsonRequest('POST', body), { params: { action } });
  const json = await jsonBody(res);
  expect(res.status, JSON.stringify(json)).toBe(status);
  return json.data ?? json.error;
}

run('DMS', () => {
  let car: string, buyer: string;
  beforeEach(async () => {
    resetAuth();
    await testDb.dealerLoan.deleteMany(); await testDb.repairOrder.deleteMany(); await testDb.sale.deleteMany(); await testDb.customer.deleteMany(); await testDb.vehicle.deleteMany();
    await testDb.activityLog.deleteMany(); await testDb.auditLog.deleteMany(); await testDb.membership.deleteMany(); await testDb.user.deleteMany(); await testDb.organization.deleteMany();
    await testDb.organization.createMany({ data: [{ id: 'org-a', name: 'Org A' }, { id: 'org-b', name: 'Org B' }] });
    await testDb.user.create({ data: { id: 'user-dealer', email: 'dealer@test.com', firstName: 'D', lastName: 'U', passwordHash: await hashPassword('Test-Fixture-Password-123!') } });
    await testDb.membership.create({ data: { userId: 'user-dealer', organizationId: 'org-a', role: 'DEALER_OWNER' } });
    useSession(authMocks.dealer);
    car = (await act('add-vehicle', { vin: '1HGCM82633A004352', year: 2003, make: 'Honda', model: 'Accord', acquisitionCost: 3000, askingPrice: 6000, purchasedAt: daysAgo(40) })).id;
    buyer = (await act('add-customer', { firstName: 'Jane', lastName: 'Doe', phone: '832-555-0100' })).id;
  });
  const deal = (extra = {}) => ({ vehicleId: car, customerId: buyer, saleType: 'CASH', salePrice: 6000, taxRate: 6.25, docFee: 100, titleFees: 50, ...extra });

  it('runs a cash sale into profit and tax', async () => {
    await act('add-expense', { vehicleId: car, category: 'Transport', amount: 250.5, spentAt: today });
    const sale = await act('desk', deal());
    await act('complete-sale', { id: sale.id, saleDate: today });
    await act('add-ledger-entry', { kind: 'EXPENSE', category: 'Rent', amount: 500, occurredAt: today });
    const d = await loadDms('org-a');
    expect(d.sales[0]).toMatchObject({ status: 'COMPLETED', taxAmount: 375, total: 6525, vehicleCost: 3250.5, profit: 2849.5 });
    expect(d.vehicles[0]).toMatchObject({ status: 'SOLD', inStock: false });
    expect(d.profitAndLoss[0]).toMatchObject({ carsSold: 1, salesTax: 375, titleFees: 50, net: 2349.5 });
    await act('desk', deal(), 422);
    await expect(deleteVehicleForOrg('org-a', 'user-dealer', car)).rejects.toMatchObject({ status: 409 });
    await act('cancel-sale', { id: sale.id });
    expect((await loadDms('org-a')).vehicles[0].inStock).toBe(true);
  });

  it('cannot sell the same car twice, even at the same moment', async () => {
    const [a, b] = [await act('desk', deal()), await act('desk', deal())];
    const results = await Promise.all([a, b].map((s) => POST(jsonRequest('POST', { id: s.id, saleDate: today }), { params: { action: 'complete-sale' } })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 422]);
  });

  it('carries a loan from first payment to payoff, with undo', async () => {
    const sale = await act('desk', deal({ saleType: 'BHPH', taxRate: 0, docFee: 0, titleFees: 0, downPayment: 2350, apr: 10, paymentCount: 26, frequency: 'BIWEEKLY', firstDueAt: daysAgo(16) }));
    await act('complete-sale', { id: sale.id, saleDate: daysAgo(30) });
    let loan = (await loadDms('org-a')).loans[0];
    expect(loan).toMatchObject({ balance: 3650, payoff: 3680, daysLate: 16 }); // $3,650 x 10% / 365 = $1 a day
    expect(loan.pastDue).toBe(Math.round(loan.paymentAmount * 200) / 100);
    await act('take-payment', { loanId: loan.id, amount: 130, method: 'Cash', paidAt: today });
    loan = (await loadDms('org-a')).loans[0];
    expect(loan.payments[0]).toMatchObject({ interest: 30, principal: 100, balanceAfter: 3550 });
    expect((await act('take-payment', { loanId: loan.id, amount: 9999, method: 'Cash', paidAt: today }, 422)).message).toContain('3550.00');
    await act('take-payment', { loanId: loan.id, amount: 10, method: 'Cash', paidAt: daysAgo(5) }, 422);
    await act('undo-payment', { loanId: loan.id });
    loan = (await loadDms('org-a')).loans[0];
    expect(loan).toMatchObject({ balance: 3650, payoff: 3680 });
    await act('take-payment', { loanId: loan.id, amount: 3680, method: 'Cash', paidAt: today });
    expect((await loadDms('org-a')).loans[0]).toMatchObject({ status: 'PAID', balance: 0, payoff: 0, pastDue: 0 });
    await act('cancel-sale', { id: sale.id }, 422);
  });

  it('puts a trade-in with a VIN into stock', async () => {
    const sale = await act('desk', deal({ tradeAllowance: 1500, tradePayoff: 0, tradeVehicle: '2008 Ford Focus', tradeVin: '1FAHP35N08W100001' }));
    await act('complete-sale', { id: sale.id, saleDate: today });
    expect((await loadDms('org-a')).vehicles.find((v) => v.vin === '1FAHP35N08W100001')).toMatchObject({ inStock: true, cost: 1500 });
  });

  it('moves parts stock with repair orders and adds own-car work to its cost', async () => {
    const part = await act('add-part', { partNumber: 'BP1', name: 'Brake pads', quantity: 2, unitCost: 30, unitPrice: 60 });
    const own = await act('open-repair-order', { vehicleId: car, complaint: 'Brakes' });
    await act('add-repair-line', { repairOrderId: own.id, kind: 'PART', partId: part.id, quantity: 3 }, 422);
    const line = await act('add-repair-line', { repairOrderId: own.id, kind: 'PART', partId: part.id, quantity: 2 });
    expect((await loadDms('org-a')).parts[0].quantity).toBe(0);
    await act('remove-repair-line', { repairOrderId: own.id, lineId: line.id });
    expect((await loadDms('org-a')).parts[0].quantity).toBe(2);
    await act('add-repair-line', { repairOrderId: own.id, kind: 'PART', partId: part.id, quantity: 1 });
    await act('close-repair-order', { id: own.id, closedAt: today });
    const d = await loadDms('org-a');
    expect(d.vehicles[0].totalCost).toBe(3030);
    expect(d.profitAndLoss[0].service).toBe(0);
  });

  it('keeps each dealership to its own records', async () => {
    const other = await testDb.vehicle.create({ data: { organizationId: 'org-b', vin: '1HGCM82633A004353', status: 'PURCHASED' } });
    const stranger = await testDb.customer.create({ data: { organizationId: 'org-b', firstName: 'X', lastName: 'Y' } });
    await act('add-expense', { vehicleId: other.id, category: 'Parts', amount: 5, spentAt: today }, 404);
    await act('update-vehicle', { id: other.id, askingPrice: 1 }, 404);
    await act('desk', deal({ customerId: stranger.id }), 404);
    await act('open-repair-order', { customerId: stranger.id, complaint: 'x' }, 404);
    expect((await loadDms('org-b')).vehicles).toHaveLength(1);
  });

  it('turns away buyers, bad CSRF and unknown actions', async () => {
    await act('constructor', {}, 404);
    const noToken = await POST(new Request('http://localhost/x', { method: 'POST', body: '{}' }), { params: { action: 'add-part' } });
    expect(noToken.status).toBe(403);
    useSession({ ...authMocks.dealer, role: 'DEALER_BUYER' });
    await act('add-task', { title: 'x', dueAt: today }, 403);
  });
});
