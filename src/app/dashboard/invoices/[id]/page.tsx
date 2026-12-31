import type { Metadata } from 'next';
import { InvoiceDetail } from './detail';

export const metadata: Metadata = { title: 'Invoice' };

export default async function InvoicePage({ params }: PageProps<'/dashboard/invoices/[id]'>) {
  const { id } = await params;
  return <InvoiceDetail id={id} />;
}
