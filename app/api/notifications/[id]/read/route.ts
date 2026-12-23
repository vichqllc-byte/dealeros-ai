import { requireCsrfToken } from '@/lib/security/guards';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { markNotificationReadForOrg } from '@/lib/server/notification-service';
import { handleRouteError, ok } from '@/lib/api/responses';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('notifications.write');
    requireCsrfToken(request);
    const data = await markNotificationReadForOrg(auth.session.organizationId, (await params).id);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
