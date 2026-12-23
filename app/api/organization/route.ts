import { z } from 'zod';
import { db } from '@/lib/db/client';
import { AppError, handleRouteError, ok } from '@/lib/api/responses';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { requireCsrfToken } from '@/lib/security/guards';
import { hasPermission } from '@/lib/rbac/permissions';
import { writeAuditLog } from '@/lib/audit/write-audit-log';

const select = {
  id: true, name: true, phone: true, address: true, website: true,
  targetRoiPercent: true, maxPurchasePrice: true, defaultTransportCost: true, defaultAuctionFees: true
} as const;

const optionalText = z.string().trim().max(200).nullable().optional();

const updateOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  phone: optionalText,
  address: optionalText,
  website: optionalText,
  targetRoiPercent: z.number().int().min(1).max(500).optional(),
  maxPurchasePrice: z.number().positive().nullable().optional(),
  defaultTransportCost: z.number().nonnegative().optional(),
  defaultAuctionFees: z.number().nonnegative().optional()
});

export async function GET() {
  try {
    const auth = await requireRoutePermission('vehicles.read');
    const organization = await db.organization.findUniqueOrThrow({ where: { id: auth.session.organizationId }, select });
    return ok({ ...organization, canSell: hasPermission(auth.session.role, 'sales.write') });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireRoutePermission('team.write');
    requireCsrfToken(request);
    const input = updateOrganizationSchema.parse(await request.json());
    if (Object.keys(input).length === 0) throw new AppError('Nothing to update', 422, 'VALIDATION_ERROR');
    const { organizationId, userId } = auth.session;
    const before = await db.organization.findUniqueOrThrow({ where: { id: organizationId }, select });
    const after = await db.organization.update({ where: { id: organizationId }, data: input, select });
    await writeAuditLog({ organizationId, actorUserId: userId, action: 'update', entityType: 'organization', entityId: organizationId, beforeState: before, afterState: after });
    return ok(after);
  } catch (error) {
    return handleRouteError(error);
  }
}
