import { requireRoutePermission } from '@/lib/server/route-auth';
import { db } from '@/lib/db/client';
import { bulkVehicleUpsertSchema } from '@/lib/validators/bulk-vehicle';
import { handleRouteError, ok } from '@/lib/api/responses';

export async function POST(request: Request) {
  try {
    const auth = await requireRoutePermission('vehicles.write');
    const body = await request.json();
    const input = bulkVehicleUpsertSchema.parse(body);

    const organizationId = auth.session.organizationId;
    const results = await Promise.all(input.items.map((item) => {
      const data = {
        year: item.year,
        make: item.make,
        model: item.model,
        trim: item.trim,
        mileage: item.mileage,
        workflowState: item.workflowState
      };
      // VINs are unique per dealership, so match within this organization only.
      // Without a VIN there is nothing to match on, so add a new vehicle.
      if (!item.vin) return db.vehicle.create({ data: { organizationId, ...data } });
      return db.vehicle.upsert({
        where: { organizationId_vin: { organizationId, vin: item.vin } },
        update: data,
        create: { organizationId, vin: item.vin, ...data }
      });
    }));

    return ok({ count: results.length, items: results }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
