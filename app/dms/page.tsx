import { DashboardShell } from '@/components/dashboard-shell';
import { DmsApp } from '@/components/dms/dms-app';
import { requireSession } from '@/lib/server/require-session';
import { loadDms } from '@/lib/server/dms/load-dms';

export const dynamic = 'force-dynamic';

export default async function DmsPage() {
  const session = await requireSession(['DEALER_OWNER', 'ADMIN']);
  const data = await loadDms(session.organizationId);
  return (
    <DashboardShell title="DealerOS DMS" subtitle="Run the whole dealership from here.">
      <DmsApp data={data} />
    </DashboardShell>
  );
}
