import { ResetPassword } from '@/components/app/auth';

export const metadata = { title: 'Reset password', referrer: 'no-referrer' as const };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) { return <ResetPassword token={(await searchParams).token ?? ''} />; }
