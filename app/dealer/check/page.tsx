import { Suspense } from 'react';
import { CheckCar } from '@/components/app/check-car';

export const metadata = { title: 'Check a car' };
export default function Page() { return <Suspense><CheckCar /></Suspense>; }
