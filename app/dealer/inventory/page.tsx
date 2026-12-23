import { Suspense } from 'react';
import { Inventory } from '@/components/app/inventory';

export const metadata = { title: 'Inventory' };
export default function Page() { return <Suspense><Inventory /></Suspense>; }
