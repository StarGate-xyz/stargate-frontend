'use client';

import './globals.css';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="mx-auto max-w-xl px-4 py-20">
          <title>Something went wrong · Stargate</title>
          <h1 className="text-4xl font-bold">Something went wrong</h1>
          <p className="mt-3 text-muted">If you were paying an invoice, don’t pay again until you’ve checked your wallet for the transaction.</p>
          <button type="button" onClick={reset} className="mt-6 min-h-11 rounded-control bg-primary px-4 font-semibold text-white">Try again</button>
        </main>
      </body>
    </html>
  );
}
