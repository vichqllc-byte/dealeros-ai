import { CustomerPage } from '@/components/app/customers';

export const metadata = { title: 'Customer' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <CustomerPage id={(await params).id} />; }
