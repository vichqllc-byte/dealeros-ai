import { db } from '@/lib/db/client';
import { requireSession } from '@/lib/server/require-session';

export const metadata = { title: 'Cars in repair' };

export default async function VendorPage() {
  const session = await requireSession(['VENDOR_MANAGER', 'ADMIN']);
  const cars = await db.vehicle.findMany({
    where: { organizationId: session.organizationId, inventoryStage: { in: ['INSPECTION', 'RECONDITIONING'] } },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, year: true, make: true, model: true, vin: true, mileage: true, inventoryStage: true, inspectionReports: { orderBy: { createdAt: 'desc' }, take: 1, select: { overallCondition: true } } }
  });
  return (
    <>
      <h1>Cars in the shop</h1>
      <p className="mb-5 mt-1 text-mute">Every car waiting for inspection or repair.</p>
      {cars.length === 0 ? <p className="rounded-lg border border-dashed border-[#c3c7cd] px-5 py-8 font-semibold">No cars need work right now.</p> : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">{cars.map((car) => (
          <li key={car.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{[car.year, car.make, car.model].filter(Boolean).join(' ') || 'Vehicle'}</p><p className="num text-sm text-mute">{[car.vin, car.mileage != null && `${car.mileage.toLocaleString('en-US')} mi`].filter(Boolean).join(', ')}</p></div><span className="rounded bg-gold-wash px-2 py-0.5 text-sm font-semibold text-gold-deep">{car.inventoryStage === 'INSPECTION' ? 'Needs inspection' : 'In repair'}</span></li>
        ))}</ul>
      )}
    </>
  );
}
