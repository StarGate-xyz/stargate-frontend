import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Loading } from '@/components/ui';
import { InvoiceList } from './list';

export const metadata: Metadata = { title: 'Invoices' };

export default function InvoicesPage() {
  return <Suspense fallback={<Loading />}><InvoiceList /></Suspense>;
}
