import { CustomerPage } from '@/components/app/customers';

export const metadata = { title: 'Customer' };
export default function Page({ params }: { params: { id: string } }) { return <CustomerPage id={params.id} />; }
