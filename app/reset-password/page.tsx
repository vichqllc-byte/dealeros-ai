import { ResetPassword } from '@/components/app/auth';

export const metadata = { title: 'Reset password', referrer: 'no-referrer' as const };
export default function Page({ searchParams }: { searchParams: { token?: string } }) { return <ResetPassword token={searchParams.token ?? ''} />; }
