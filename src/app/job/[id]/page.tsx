import type { Metadata } from 'next';
import { ClientJob } from './client';

export const metadata: Metadata = { title: 'Job', robots: { index: false, follow: false } };

export default async function JobPage({ params }: PageProps<'/job/[id]'>) {
  const { id } = await params;
  return <ClientJob id={id} />;
}
