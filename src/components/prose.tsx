import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from './brand';

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
        <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-4 border-l-4 border-warn pl-3">This text covers a testnet beta. It was written in plain language by the project and has not been reviewed by a lawyer.</p>
        <div className="mt-8 space-y-4 [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
