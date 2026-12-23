import { z } from 'zod';
import { handleRouteError, ok } from '@/lib/api/responses';
import { enforceRateLimit, requireCsrfToken } from '@/lib/security/guards';
import { changePassword } from '@/lib/server/auth-service';
import { requireSession } from '@/lib/server/route-auth';

const schema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) });

export async function POST(request: Request) {
  try {
    const { session } = await requireSession();
    requireCsrfToken(request);
    enforceRateLimit(request, `account:password:${session.userId}`, 10, 15 * 60);
    const input = schema.parse(await request.json());
    return ok(await changePassword(session, input.currentPassword, input.newPassword));
  } catch (error) {
    return handleRouteError(error);
  }
}
