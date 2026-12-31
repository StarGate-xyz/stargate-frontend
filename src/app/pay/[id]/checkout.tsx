'use client';

import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { Logo } from '@/components/brand';
import { Qr } from '@/components/qr';
import { Button, CopyValue, ExternalLink, LoadError, Loading, Notice, Spinner, TestnetTag } from '@/components/ui';
import { exactAmount, formatUsdc } from '@/lib/amount';
import { explorerTx, formatRemaining, shorten } from '@/lib/format';
import type { Problem } from '@/lib/problems';
import { paymentUri } from '@/lib/sep7';
import type { Checkout, CheckoutInvoice } from '@/lib/types';
import { preloadWallets, WALLET_NAMES, type WalletId } from '@/lib/wallets';
import { Receipt } from './receipt';
import { useInvoice, useNow, useTouch } from './use-invoice';
import { useLedgerCheck, usePayment, type Step } from './use-payment';

/** The API stops preparing payments this long before expiry. */
const LAST_CALL_MS = 15_000;

export function CheckoutPage({ id }: { id: string }) {
  const payment = usePayment(id);
  const { state, offline, clockOffset, retry } = useInvoice(id, payment.step.kind === 'sending' || payment.step.kind === 'sent');
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-3">
      <header className="no-print flex items-center justify-between">
        <Logo />
        {state.kind === 'ready' && state.checkout.network.name === 'testnet' && <TestnetTag />}
      </header>
      <main id="main" className="flex-1 py-5 sm:py-10">
        {state.kind === 'loading' && <><h1 className="sr-only">Pay invoice</h1><Loading label="Loading invoice" /></>}
        {state.kind === 'missing' && (
          <>
            <h1 className="text-3xl font-bold tracking-tight">Invoice not found</h1>
            <p className="mt-3 text-muted">This payment link doesn’t match any invoice. Check that you copied all of it, or ask the merchant for a new one.</p>
          </>
        )}
        {state.kind === 'error' && <><h1 className="mb-4 text-3xl font-bold tracking-tight">Pay invoice</h1>
          {payment.step.kind === 'sent' && (
            <div className="mb-4">
              <Notice tone="warn" title="You already sent a payment. Don’t pay again.">
                We can’t show its status until we reach Stargate. Your transaction: <span className="break-all font-mono text-sm">{payment.step.submission.hash}</span>
              </Notice>
            </div>
          )}
          <LoadError message={`${state.message} We keep trying.`} onRetry={retry} /></>}
        {state.kind === 'ready' && <Ready checkout={state.checkout} payment={payment} offline={offline} clockOffset={clockOffset} />}
      </main>
      <footer className="no-print py-4 text-sm text-muted">
        You pay the merchant directly from your own wallet. Stargate never holds your money. <Link href="/terms" className="underline underline-offset-4">Terms</Link>
      </footer>
    </div>
  );
}

type Payment = ReturnType<typeof usePayment>;

function Ready({ checkout, payment, offline, clockOffset }: { checkout: Checkout; payment: Payment; offline: boolean; clockOffset: number }) {
  const { invoice, network } = checkout;
  const { step, problem, stop, accepted } = payment;
  const now = useNow();
  const submission = step.kind === 'sent' ? step.submission : undefined;
  const remaining = now === undefined ? undefined : Date.parse(invoice.expires_at) - (now + clockOffset);
  const closing = remaining !== undefined && remaining <= LAST_CALL_MS;
  const inFlight = step.kind === 'sending' || step.kind === 'sent';
  const payable = invoice.status === 'pending' && !invoice.cancelling && !closing && !inFlight;

  useLedgerCheck({ id: invoice.id, horizonUrl: network.horizon_url, submission: invoice.status === 'paid' ? undefined : submission }, {
    onAccepted: accepted,
    onLost: (refused) => stop({
      title: 'Your payment did not go through',
      body: `${refused ? 'The network refused it' : 'It never reached the network and has now expired'}, so no USDC left your wallet. It is safe to pay again if the invoice is still open.`,
    }),
  });

  if (invoice.status === 'paid') return <Receipt invoice={invoice} network={network.name} ownHash={submission?.hash} />;

  // A signature request that is already open may still finish, so keep saying what the wallet is doing.
  const signing = step.kind === 'signing' && invoice.status === 'pending';
  return (
    <>
      <p className="break-words text-muted">Payment to <strong className="text-ink">{invoice.merchant_name}</strong></p>
      <h1 className="mt-1 break-words text-4xl font-bold tracking-tight sm:text-5xl">{formatUsdc(invoice.amount_usdc)} <span className="text-2xl text-muted">USDC</span></h1>
      {invoice.description && <p className="mt-3 whitespace-pre-line break-words">{invoice.description}</p>}
      {payable && (
        <p className="mt-3 text-muted">
          Time left to pay: <span role="timer" className={remaining !== undefined && remaining < 120_000 ? 'font-bold text-warn' : 'font-semibold text-ink'}>{remaining === undefined ? '…' : formatRemaining(remaining)}</span>
        </p>
      )}
      <div className="mt-6 space-y-5">
        <div aria-live="polite" className="space-y-5">
          <Progress step={step} invoice={invoice} network={network.name} closing={closing} />
          {offline && <Notice tone="warn" title="Connection trouble">We can’t reach Stargate right now. We keep trying, and this page updates by itself.</Notice>}
          {problem && step.kind === 'choose' && <ProblemNotice problem={problem} />}
        </div>
        {(payable || signing) && <Pay checkout={checkout} payment={payment} clockOffset={clockOffset} />}
      </div>
    </>
  );
}

function ProblemNotice({ problem: { title, body, link } }: { problem: Problem }) {
  return (
    <Notice tone="bad" title={title} action={link && <ExternalLink href={link.href} className="font-semibold">{link.label}</ExternalLink>}>{body}</Notice>
  );
}

/** What is happening to the payment right now. Announced to screen readers. */
function Progress({ step, invoice: { status, cancelling }, network, closing }: { step: Step; invoice: CheckoutInvoice; network: 'testnet' | 'public'; closing: boolean }) {
  if (step.kind === 'sending') return <Notice title={<Busy>Sending your payment…</Busy>}>Keep this page open.</Notice>;
  if (step.kind === 'sent') {
    const { hash, state } = step.submission;
    const link = <ExternalLink href={explorerTx(hash, network)} className="font-semibold">View your transaction</ExternalLink>;
    if (status !== 'pending') {
      return state === 'accepted' ? (
        <Notice tone="warn" title={`The invoice was ${status} before your payment settled it`} action={link}>
          Your payment is on the ledger and the money went to the merchant. Don’t pay again. Contact the merchant and show them this transaction.
        </Notice>
      ) : (
        <Notice tone="warn" title={`This invoice is ${status}, and we’re still checking your payment`} action={link}>
          Don’t pay again. We’re asking the network whether your payment arrived.
        </Notice>
      );
    }
    return state === 'accepted' ? (
      <Notice title={<Busy>Payment sent. Waiting for confirmation…</Busy>} action={link}>
        The network has your payment. Confirmation usually takes a few seconds. You don’t need to do anything else.
        {cancelling && ' The merchant asked to cancel this invoice. If your payment arrived in time, it still counts.'}
      </Notice>
    ) : (
      <Notice tone="warn" title={<Busy>Your payment may have gone through. Don’t pay again.</Busy>} action={link}>
        We lost the connection after you signed, so we’re still checking with the network. This can take up to six minutes. You can leave this page open.
      </Notice>
    );
  }
  if (status === 'expired') return <Notice title="This invoice has expired">It can no longer be paid. Ask the merchant for a new one. If you already sent a payment, contact them and don’t pay again.</Notice>;
  if (status === 'cancelled') return <Notice title="This invoice was cancelled">The merchant cancelled it, so it can no longer be paid. If you already sent a payment, contact them.</Notice>;
  if (cancelling) return <Notice title={<Busy>The merchant is cancelling this invoice</Busy>}>Please don’t pay it. If you already sent a payment, keep this page open: it shows whether the payment counted.</Notice>;
  if (closing) return <Notice title={<Busy>Time is up</Busy>}>We’re checking for a payment that arrived at the last moment. If you haven’t paid, ask the merchant for a new invoice.</Notice>;
  return null;
}

function Busy({ children }: { children: ReactNode }) {
  return <span className="flex items-start gap-2"><span className="mt-1 leading-none"><Spinner /></span><span>{children}</span></span>;
}

const WORKING = { connecting: 'Approve the connection in', preparing: 'Preparing your payment for', signing: 'Confirm the payment in' };

function Pay({ checkout, payment, clockOffset }: { checkout: Checkout; payment: Payment; clockOffset: number }) {
  const { step, start, confirm, stop } = payment;
  const { invoice, network } = checkout;
  const testnet = network.name === 'testnet';
  const touch = useTouch();
  const wallets: WalletId[] = touch ? ['albedo', 'freighter'] : ['freighter', 'albedo'];
  useEffect(preloadWallets, []);

  if (step.kind === 'ready') {
    const wallet = WALLET_NAMES[step.wallet];
    return (
      <section aria-labelledby="confirm" className="rounded-card border border-line bg-surface p-5">
        <h2 id="confirm" className="text-xl font-bold">Confirm in {wallet}</h2>
        <p className="mt-2 text-muted">Paying from <span className="font-mono text-sm text-ink">{shorten(step.payer)}</span>. {wallet} opens again so you can check and sign.</p>
        <Button className="mt-5 w-full" onClick={() => void confirm(checkout, clockOffset)}>Sign and pay {formatUsdc(invoice.amount_usdc)} USDC</Button>
        <Button variant="quiet" className="mt-2 w-full" onClick={() => stop()}>Use another wallet</Button>
      </section>
    );
  }
  const working = step.kind === 'connecting' || step.kind === 'preparing' || step.kind === 'signing' ? step : undefined;
  const uri = paymentUri(checkout);
  return (
    <>
      <section aria-labelledby="wallets" className="rounded-card border border-line bg-surface p-5">
        <h2 id="wallets" className="text-xl font-bold">Pay with your wallet</h2>
        <div className="mt-4 space-y-3">
          {wallets.map((wallet, i) => (
            <Button key={wallet} variant={i ? 'secondary' : 'primary'} className="w-full" busy={working?.wallet === wallet} disabled={Boolean(working)} onClick={() => void start(checkout, wallet)}>Pay with {WALLET_NAMES[wallet]}</Button>
          ))}
        </div>
        <p role="status" className="mt-3 text-sm text-muted">
          {working ? `${WORKING[working.kind]} ${WALLET_NAMES[working.wallet]}…` : touch ? 'Albedo opens in a new tab and needs no install. Freighter needs its browser extension.' : 'Freighter is a browser extension. Albedo opens in a new window and needs no install.'}
        </p>
      </section>

      <Disclosure title="Pay with a mobile wallet">
        <p className="text-muted">Scan this with a Stellar wallet that supports payment requests{testnet && ' and is switched to testnet'}.</p>
        <div className="mt-4 flex justify-center"><Qr value={uri} label="QR code with the payment request for a Stellar wallet" size={264} /></div>
        {/* A button, not a link: Albedo's library takes over clicks on web+stellar links. */}
        <Button variant="secondary" className="mt-4 w-full" onClick={() => window.location.assign(uri)}>Open in a wallet on this device</Button>
      </Disclosure>

      <Disclosure title="Pay manually">
        <Notice tone="warn" title="Send the exact amount, in one payment">A different amount or asset won’t settle this invoice, and only the merchant can refund you.</Notice>
        <div className="mt-3">
          <CopyValue label="Amount" value={exactAmount(invoice.amount_usdc)} />
          <CopyValue label="Address" value={invoice.muxed_address} note="It starts with M and identifies this invoice. If your wallet doesn’t accept it, use another way to pay." />
          <CopyValue label="Asset issuer" value={network.usdc_issuer} note={`Send USDC from this issuer, on Stellar ${testnet ? 'testnet' : 'mainnet'}.`} />
        </div>
      </Disclosure>
      {testnet && <p className="text-sm text-muted">New to this? <ExternalLink href="/docs#testnet-usdc">Set up a wallet with testnet USDC</ExternalLink></p>}
    </>
  );
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-card border border-line bg-surface">
      <summary className="flex min-h-12 list-none items-center justify-between gap-4 px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 transition-transform group-open:rotate-180"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </summary>
      <div className="border-t border-line p-5">{children}</div>
    </details>
  );
}
