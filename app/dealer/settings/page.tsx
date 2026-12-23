import { SettingsPage } from '@/components/app/settings';
import { hasPermission } from '@/lib/rbac/permissions';
import { requireSession } from '@/lib/server/require-session';

export const metadata = { title: 'Settings' };
export default async function Page() {
  const session = await requireSession(['DEALER_OWNER', 'DEALER_BUYER', 'ADMIN']);
  return <SettingsPage canManage={hasPermission(session.role, 'team.write')} billingReady={Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_STARTER_MONTHLY)} />;
}
