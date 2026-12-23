import { Today } from '@/components/app/today';
import { db } from '@/lib/db/client';
import { requireSession } from '@/lib/server/require-session';

export const metadata = { title: 'Today' };
export default async function Page() {
  const session = await requireSession(['DEALER_OWNER', 'DEALER_BUYER', 'ADMIN']);
  const user = await db.user.findUnique({ where: { id: session.userId }, select: { firstName: true } });
  return <Today firstName={user?.firstName ?? 'there'} />;
}
