import type { Metadata } from 'next';
import { CheckoutPage } from './checkout';

export const metadata: Metadata = { title: 'Pay invoice', robots: { index: false, follow: false } };

export default async function PayPage({ params }: PageProps<'/pay/[id]'>) {
  const { id } = await params;
  return <CheckoutPage id={id} />;
}
