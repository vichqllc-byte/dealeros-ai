import { Shell } from '@/components/app/shell';
import { db } from '@/lib/db/client';
import { hasPermission } from '@/lib/rbac/permissions';
import { requireSession } from '@/lib/server/require-session';

export default async function DealerLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession(['DEALER_OWNER', 'DEALER_BUYER', 'ADMIN']);
  const organization = await db.organization.findUnique({ where: { id: session.organizationId }, select: { name: true } });
  return <Shell business={organization?.name ?? ''} email={session.email} canSell={hasPermission(session.role, 'sales.read')}>{children}</Shell>;
}
