'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button, ExternalLink, Notice } from '@/components/ui';
import { formatUsdc } from '@/lib/amount';
import { explorerTx, formatDate } from '@/lib/format';
import type { CheckoutInvoice } from '@/lib/types';

export function Receipt({ invoice, network, ownHash }: { invoice: CheckoutInvoice; network: 'testnet' | 'public'; ownHash?: string }) {
  const hash = invoice.payment_tx_hash;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <article aria-label="Receipt" className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="border-b border-line bg-ok-tint p-6">
        <svg aria-hidden="true" viewBox="0 0 40 40" className="size-10 text-ok"><circle cx="20" cy="20" r="18.5" fill="none" stroke="currentColor" strokeWidth="3" /><path d="m12 20.5 5.5 5.5L28.5 15" fill="none" stroke="currentColor" strokeWidth="3.5" /></svg>
        <h1 ref={heading} tabIndex={-1} className="mt-3 text-3xl font-bold tracking-tight outline-none">Paid</h1>
        <p className="tabular mt-1 break-words text-xl font-semibold">{formatUsdc(invoice.amount_usdc)} USDC to {invoice.merchant_name}</p>
      </div>
      <div className="p-6">
        {ownHash && hash && ownHash !== hash && (
          <div className="mb-4">
            <Notice tone="warn" title="A different payment settled this invoice" action={<ExternalLink href={explorerTx(ownHash, network)}>View your transaction</ExternalLink>}>If yours also went through, ask the merchant for a refund.</Notice>
          </div>
        )}
        <dl className="divide-y divide-line">
          {invoice.description && <Row label="For"><span className="whitespace-pre-line">{invoice.description}</span></Row>}
          {invoice.paid_at && <Row label="Date">{formatDate(invoice.paid_at)}</Row>}
          <Row label="Invoice"><span className="break-all font-mono text-sm">{invoice.id}</span></Row>
          {hash && <Row label="Transaction"><ExternalLink href={explorerTx(hash, network)} className="break-all font-mono text-sm">{hash}</ExternalLink></Row>}
          {network === 'testnet' && <Row label="Network">Stellar testnet. Not real money.</Row>}
        </dl>
        <Button variant="secondary" className="no-print mt-5 w-full" onClick={() => window.print()}>Print receipt</Button>
      </div>
    </article>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr]"><dt className="text-muted">{label}</dt><dd className="min-w-0 break-words">{children}</dd></div>;
}
