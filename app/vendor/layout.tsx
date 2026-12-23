import { Shell } from '@/components/app/shell';
import { db } from '@/lib/db/client';
import { requireSession } from '@/lib/server/require-session';

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession(['VENDOR_MANAGER', 'ADMIN']);
  const organization = await db.organization.findUnique({ where: { id: session.organizationId }, select: { name: true } });
  return <Shell dealer={false} business={organization?.name ?? ''} email={session.email}>{children}</Shell>;
}
