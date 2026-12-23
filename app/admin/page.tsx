import { loadAdminDashboard } from '@/lib/loaders/dashboard';
import { requireSession } from '@/lib/server/require-session';

export const metadata = { title: 'Admin' };

export default async function AdminPage() {
  const session = await requireSession(['ADMIN']);
  const data = await loadAdminDashboard(session.organizationId);
  const totals: Array<[string, number]> = [['Users', data.userCount], ['Cars', data.vehicleCount], ['Customers', data.customerCount], ['Deals', data.dealCount], ['Logged changes', data.auditCount]];
  return (
    <>
      <h1 className="mb-5">{data.organizationName}</h1>
      <dl className="panel grid grid-cols-2 gap-5 sm:grid-cols-5">{totals.map(([label, value]) => <div key={label}><dt className="text-sm text-mute">{label}</dt><dd className="num text-xl font-bold">{value}</dd></div>)}</dl>
      <h2 className="mb-2 mt-6">Recent activity</h2>
      <ul className="divide-y divide-line rounded-lg border border-line bg-white">{data.recentActivity.map((item) => <li key={item.id} className="p-4">{item.summary}</li>)}</ul>
    </>
  );
}
