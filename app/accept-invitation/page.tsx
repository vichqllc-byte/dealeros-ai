import { AcceptInvitation } from '@/components/app/auth';

export const metadata = { title: 'Join the team', referrer: 'no-referrer' as const };
export default function Page({ searchParams }: { searchParams: { token?: string } }) { return <AcceptInvitation token={searchParams.token ?? ''} />; }
