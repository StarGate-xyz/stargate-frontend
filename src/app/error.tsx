'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-20">
      <h1 className="text-4xl font-bold tracking-tight">Something went wrong</h1>
      <p className="mt-3 text-muted">This page hit a problem. If you were paying an invoice, don’t pay again until you’ve checked your wallet for the transaction.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
