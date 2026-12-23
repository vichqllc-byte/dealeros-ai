import { SalePage } from '@/components/app/sales';

export const metadata = { title: 'Sale' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <SalePage id={(await params).id} />; }
