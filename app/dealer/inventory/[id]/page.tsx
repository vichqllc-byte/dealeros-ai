import { CarPage } from '@/components/app/car-page';

export const metadata = { title: 'Car' };
export default function Page({ params }: { params: { id: string } }) { return <CarPage id={params.id} />; }
