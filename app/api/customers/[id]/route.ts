import { requireCsrfToken } from '@/lib/security/guards';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { updateCustomerForOrg } from '@/lib/server/customer-service';
import { handleRouteError, ok } from '@/lib/api/responses';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('customers.write');
    requireCsrfToken(request);
    const body = await request.json();
    const data = await updateCustomerForOrg(auth.session.organizationId, auth.session.userId, (await params).id, body);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
