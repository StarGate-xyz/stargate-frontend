import type { Metadata } from 'next';
import { Logo } from '@/components/brand';
import { ButtonLink } from '@/components/ui';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-3">
      <header><Logo /></header>
      <main id="main" className="py-16">
        <h1 className="text-4xl font-bold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted">The address may be mistyped, or the page has moved.</p>
        <ButtonLink href="/" className="mt-6">Go to the start page</ButtonLink>
      </main>
    </div>
  );
}
