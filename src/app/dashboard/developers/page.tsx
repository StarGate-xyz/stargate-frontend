import type { Metadata } from 'next';
import Link from 'next/link';
import { ApiKeys } from './api-keys';
import { Webhooks } from './webhooks';

export const metadata: Metadata = { title: 'Developers' };

export default function DevelopersPage() {
  return (
    <div className="max-w-3xl space-y-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Developers</h1>
        <p className="mt-2 text-muted">Create invoices from your server and hear about payments as they settle. <Link href="/docs" className="text-link underline underline-offset-4">Read the docs</Link></p>
      </div>
      <ApiKeys />
      <Webhooks />
    </div>
  );
}
