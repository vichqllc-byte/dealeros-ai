import { requireCsrfToken } from '@/lib/security/guards';
import { requireRoutePermission } from '@/lib/server/route-auth';
import { updateMembershipRoleForOrg } from '@/lib/server/role-service';
import { handleRouteError, ok } from '@/lib/api/responses';

export async function PATCH(request: Request, { params }: { params: Promise<{ membershipId: string }> }) {
  try {
    const auth = await requireRoutePermission('roles.manage');
    requireCsrfToken(request);
    const body = await request.json();
    const data = await updateMembershipRoleForOrg(auth.session.organizationId, (await params).membershipId, body);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
