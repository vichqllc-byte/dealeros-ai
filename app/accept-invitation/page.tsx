import { AcceptInvitation } from '@/components/app/auth';

export const metadata = { title: 'Join the team', referrer: 'no-referrer' as const };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) { return <AcceptInvitation token={(await searchParams).token ?? ''} />; }
