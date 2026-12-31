'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Qr } from '@/components/qr';
import { ButtonLink, ConfirmButton, CopyButton, ExternalLink, LoadError, Loading, Notice, StatusBadge } from '@/components/ui';
import { formatUsdc } from '@/lib/amount';
import { api } from '@/lib/api';
import { explorerAccount, explorerTx, formatDate, shorten } from '@/lib/format';
import { OUTCOMES } from '@/lib/problems';
import type { Invoice, Payment } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { invoiceName } from '../../invoice-table';

type Detail = { invoice: Invoice; payments: Payment[] };
const REFRESH_MS = 15_000;
const CANCELLING_MS = 4_000;

export function InvoiceDetail({ id }: { id: string }) {
  const { data, error, code, settled, reload } = useApi<Detail>(`/invoices/${encodeURIComponent(id)}`);
  const pending = data?.invoice.status === 'pending';
  const cancelling = pending && data.invoice.cancelling;
  const open = pending && !cancelling;

  useEffect(() => {
    if (!pending) return;
    // Counted from the last answer. A fixed interval would abort every read slower than itself.
    const wait = cancelling ? CANCELLING_MS : REFRESH_MS;
    const tick = () => { if (document.hidden) timer = setTimeout(tick, wait); else reload(); };
    let timer = setTimeout(tick, wait);
    return () => clearTimeout(timer);
  }, [pending, cancelling, reload, settled]);

  if (!data) {
    if (code === 'INVOICE_NOT_FOUND' || code === 'VALIDATION_FAILED') {
      return <Notice title="Invoice not found" action={<ButtonLink href="/dashboard/invoices" variant="secondary">All invoices</ButtonLink>}>It may belong to another account.</Notice>;
    }
    return error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading invoice" />;
  }
  const { invoice, payments } = data;
  return (
    <div className="space-y-8">
      <div>
        <Link href="/dashboard/invoices" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">All invoices</Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 break-words text-3xl font-bold tracking-tight sm:text-4xl">{formatUsdc(invoice.amount_usdc)} USDC</h1>
          <StatusBadge status={invoice.status} cancelling={invoice.cancelling} />
        </div>
        <p className="mt-2 break-words text-lg text-muted">{invoiceName(invoice)}</p>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-8">
          {error && <Notice tone="warn" title="This may be out of date">{error} We keep trying.</Notice>}
          {cancelling && (
            <Notice tone="warn" title="Cancelling this invoice">
              The payment link has stopped working. We’re checking that no payment was already on its way, which usually takes a minute or two. If one was, the invoice becomes paid instead.
            </Notice>
          )}
          {open && (
            <section aria-labelledby="share" className="rounded-card border border-line bg-surface p-5">
              <h2 id="share" className="text-xl font-bold">Share the payment link</h2>
              <p className="mt-2 break-all rounded-control bg-sunken p-3 font-mono text-sm">{invoice.payment_url}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <CopyButton value={invoice.payment_url} label="Copy link" variant="primary" />
                <ButtonLink href={`/pay/${invoice.id}`} target="_blank" variant="secondary">Open checkout</ButtonLink>
              </div>
            </section>
          )}
          <section aria-labelledby="payments">
            <h2 id="payments" className="text-xl font-bold">Payments</h2>
            {payments.length === 0 ? (
              <p className="mt-3 rounded-card border border-dashed border-control p-5 text-muted">{pending ? 'Nothing has arrived yet. This page updates by itself.' : 'No payment arrived for this invoice.'}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {payments.map((p) => {
                  const outcome = OUTCOMES[p.outcome] ?? { label: p.outcome, explanation: '' };
                  return (
                    <li key={p.tx_hash} className={`rounded-card border bg-surface p-4 ${p.outcome === 'matched' ? 'border-line' : 'border-warn'}`}>
                      <div className="flex flex-wrap justify-between gap-x-4">
                        <p className="font-bold">{formatUsdc(p.amount_usdc)} USDC</p>
                        <p className={`font-semibold ${p.outcome === 'matched' ? 'text-ok' : 'text-warn'}`}>{outcome.label}</p>
                      </div>
                      <p className="mt-1 text-sm">{outcome.explanation}</p>
                      <p className="mt-2 text-sm text-muted">
                        {formatDate(p.ledger_closed_at)}, from <ExternalLink href={explorerAccount(p.payer)}>{shorten(p.payer)}</ExternalLink>. <ExternalLink href={explorerTx(p.tx_hash)}>View transaction</ExternalLink>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-labelledby="details">
            <h2 id="details" className="text-xl font-bold">Details</h2>
            <dl className="mt-3 divide-y divide-line border-y border-line">
              <Row label="Created">{formatDate(invoice.created_at)}</Row>
              <Row label={pending ? 'Expires' : 'Expiry'}>{formatDate(invoice.expires_at)}</Row>
              {invoice.paid_at && <Row label="Paid">{formatDate(invoice.paid_at)}</Row>}
              {invoice.description && <Row label="Description">{invoice.description}</Row>}
              {invoice.reference && <Row label="Reference">{invoice.reference}</Row>}
              <Row label="Paid to"><ExternalLink href={explorerAccount(invoice.destination)}>{shorten(invoice.destination, 8, 8)}</ExternalLink></Row>
              <Row label="Invoice ID"><span className="font-mono text-sm">{invoice.id}</span></Row>
            </dl>
          </section>
        </div>
        {open && (
          <aside className="space-y-5">
            <div className="rounded-card border border-line bg-surface p-5">
              <div className="flex justify-center"><Qr value={invoice.payment_url} label="QR code for the payment link" size={200} /></div>
              <p className="mt-3 text-center text-sm text-muted">Scan to open the checkout page on a phone.</p>
            </div>
            <ConfirmButton label="Cancel invoice" title="Cancel this invoice?" confirm="Cancel invoice" className="w-full"
              body="The payment link stops working right away. If a payment is already on its way, the invoice becomes paid instead."
              onConfirm={async () => {
                try { await api(`/invoices/${encodeURIComponent(invoice.id)}/cancel`, { method: 'POST' }); } finally { reload(); }
              }} />
          </aside>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
