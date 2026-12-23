import { requireRoutePermission } from '@/lib/server/route-auth';
import { createFinancingApplicationForSale, listFinancingApplicationsForSale } from '@/lib/server/sales/financing-service';
import { handleRouteError, ok } from '@/lib/api/responses';
import { requireCsrfToken } from '@/lib/security/guards';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('sales.read');
    const data = await listFinancingApplicationsForSale(auth.session.organizationId, (await params).id);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoutePermission('sales.write');
    requireCsrfToken(request);
    const body = await request.json();
    const data = await createFinancingApplicationForSale(auth.session.organizationId, auth.session.userId, (await params).id, body);
    return ok(data, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
