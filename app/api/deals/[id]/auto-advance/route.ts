import { requireCsrfToken } from '@/lib/security/guards';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { autoAdvanceDealForOrg } from '@/lib/server/deal-service';
import { handleRouteError, ok } from '@/lib/api/responses';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('deals.write');
    requireCsrfToken(request);
    const data = await autoAdvanceDealForOrg(auth.session.organizationId, auth.session.userId, (await params).id);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
