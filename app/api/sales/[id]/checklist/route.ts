import { requireRoutePermission } from '@/lib/server/route-auth';
import { updateDeliveryChecklistItemForOrg } from '@/lib/server/sales/sale-service';
import { updateDeliveryChecklistSchema } from '@/lib/validators/sales';
import { handleRouteError, ok } from '@/lib/api/responses';
import { requireCsrfToken } from '@/lib/security/guards';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('sales.write');
    requireCsrfToken(request);
    const body = await request.json();
    const { itemId, completed } = updateDeliveryChecklistSchema.parse(body);
    const data = await updateDeliveryChecklistItemForOrg(auth.session.organizationId, auth.session.userId, (await params).id, itemId, completed);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
