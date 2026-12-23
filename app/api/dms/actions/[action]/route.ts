import { handleRouteError, ok } from '@/lib/api/responses';
import { requireCsrfToken } from '@/lib/security/guards';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { runDmsAction } from '@/lib/server/dms/dms-actions';

export async function POST(request: Request, { params }: { params: { action: string } }) {
  try {
    const { session } = await requireRoutePermission('dms.manage');
    requireCsrfToken(request);
    return ok(await runDmsAction(session.organizationId, session.userId, params.action, await request.json()));
  } catch (error) {
    return handleRouteError(error);
  }
}
