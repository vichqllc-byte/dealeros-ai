import { CarPage } from '@/components/app/car-page';

export const metadata = { title: 'Car' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <CarPage id={(await params).id} />; }
