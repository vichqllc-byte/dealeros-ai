import { AppNav } from '@/components/app-nav';
import { getSession } from '@/lib/auth/session';

export async function DashboardShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const session = await getSession();
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto min-h-screen max-w-7xl lg:grid lg:grid-cols-[220px_1fr]">
        <aside className="border-b border-border bg-surface p-4 lg:border-b-0 lg:border-r lg:p-6">
          <div className="mb-4 lg:mb-8">
            <div className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">DealerOS</div>
            <h1 className="mt-1 text-xl font-bold lg:mt-2">{title}</h1>
            <p className="mt-1 text-sm text-neutral-600">{subtitle}</p>
          </div>
          <AppNav role={session?.role ?? ''} />
        </aside>
        <main className="min-w-0 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
