import { SalePage } from '@/components/app/sales';

export const metadata = { title: 'Sale' };
export default function Page({ params }: { params: { id: string } }) { return <SalePage id={params.id} />; }
