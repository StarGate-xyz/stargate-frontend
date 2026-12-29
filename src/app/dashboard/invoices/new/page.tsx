import type { Metadata } from 'next';
import { NewInvoiceForm } from './form';

export const metadata: Metadata = { title: 'New invoice' };

export default function NewInvoicePage() {
  return <NewInvoiceForm />;
}
