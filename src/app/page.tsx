import Link from 'next/link';
import { Logo, SiteFooter, SiteHeader } from '@/components/brand';
import { Code } from '@/components/code';
import { ButtonLink } from '@/components/ui';
import { appUrl } from '@/lib/env';
import { createInvoice, VERIFY_NODE } from '@/lib/snippets';

const LINK = 'text-link underline underline-offset-4';

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <h1 className="text-5xl font-bold tracking-[-0.035em] sm:text-6xl lg:text-7xl">Get paid in USDC, straight to your wallet.</h1>
            <p className="mt-6 max-w-xl text-lg text-muted">Create an invoice and share the link. Your customer pays from their own Stellar wallet to yours. Stargate watches the ledger and tells you when the money is there.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" className="px-6 text-lg">Create an account</ButtonLink>
              <ButtonLink href="/docs" variant="secondary" className="px-6 text-lg">Read the docs</ButtonLink>
            </div>
            <p className="mt-5 max-w-xl border-l-4 border-warn pl-3 text-sm">Stargate runs on <strong>Stellar testnet</strong> today. You can try everything, but testnet USDC is not real money.</p>
          </div>
          <SettlementPath />
        </section>

        <section aria-labelledby="how" className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[20rem_1fr] lg:py-24">
            <h2 id="how" className="text-4xl font-bold tracking-tight">From invoice to paid</h2>
            <ol className="relative ml-4 space-y-10 border-l-2 border-line pl-8">
              <Step n={1} title="You create an invoice">Set an amount in the dashboard or through the API. You get a payment link and a QR code.</Step>
              <Step n={2} title="Your customer pays from their wallet">They open the link, connect Freighter or Albedo, and sign. Or they scan a code with a mobile wallet. The payment goes directly to your Stellar account.</Step>
              <Step n={3} title="The ledger settles it">Stargate reads the payment from the Stellar ledger and matches it to the invoice. The amount has to be exact and on time. There is no button or API call that marks an invoice paid.</Step>
              <Step n={4} title="Your server hears about it">A signed webhook tells your system the invoice is paid, so you can ship the order.</Step>
            </ol>
          </div>
        </section>

        <section aria-labelledby="custody" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="custody" className="max-w-2xl text-4xl font-bold tracking-tight">We never hold your money, so we can’t lose it or freeze it.</h2>
          <p className="mt-5 max-w-2xl text-lg text-muted">Most payment processors collect the money first and pay you later. Here there is no balance to withdraw and no payout to wait for.</p>
          <dl className="mt-10 grid gap-x-16 md:grid-cols-2">
            <Fact term="Your keys stay with you">We only store your public address. Stargate has no key that could move your funds.</Fact>
            <Fact term="Payers check before they sign">The customer’s wallet shows the amount and the destination, and nothing moves without their signature.</Fact>
            <Fact term="Your address is protected">Changing where the money goes takes your password. An API key can’t do it.</Fact>
            <Fact term="You can check our work">Every payment is a public Stellar transaction, and <a href="https://github.com/StarGate-xyz" className={LINK}>the code is open source</a>.</Fact>
          </dl>
          <p className="mt-8 max-w-2xl text-muted">The trade-off: refunds are yours to send. If someone overpays or pays late, the money is already in your account, and the dashboard shows you what happened.</p>
        </section>

        <section aria-labelledby="developers" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="developers" className="max-w-xl text-4xl font-bold tracking-tight">One request to charge, one webhook to know.</h2>
              <Link href="/docs" className={`${LINK} inline-flex min-h-11 items-center`}>Full documentation</Link>
            </div>
            <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_1.25fr]">
              <div className="min-w-0"><Code label="Create an invoice">{createInvoice(appUrl())}</Code>
                <p className="mt-4 text-muted">The response has a <code className="font-mono text-sm">payment_url</code> to send to your customer. Repeating a request with the same idempotency key returns the same invoice.</p>
              </div>
              <div className="min-w-0"><Code label="Verify a webhook (Node.js)">{VERIFY_NODE}</Code></div>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq" className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[20rem_1fr] lg:py-24">
          <h2 id="faq" className="text-4xl font-bold tracking-tight">Questions</h2>
          <div className="divide-y divide-line border-y border-line">
            <Question q="Can I take real payments with it?">Not yet. Stargate runs on Stellar’s test network, where USDC has no value. It is there to try, build against and review.</Question>
            <Question q="What do I need to receive payments?">A Stellar account with a USDC trustline. That is a setting in your wallet that lets it hold USDC. <Link href="/docs#testnet-usdc" className={LINK}>The guide</Link> walks you through it.</Question>
            <Question q="What if someone sends the wrong amount?">The money reaches your account, but the invoice isn’t marked paid. The dashboard shows the payment and why it didn’t match, so you can refund it or sort it out with the payer.</Question>
            <Question q="Do payers need an account with Stargate?">No. They need a Stellar wallet with enough USDC and a little XLM for the network fee.</Question>
            <Question q="Are payers checked?">When a payer connects a wallet at checkout, its address is checked against an on-chain compliance contract before a payment is prepared. A blocked address can’t continue.</Question>
            <Question q="Do you support cards or bank transfers?">No. Stargate handles USDC on Stellar, and nothing else.</Question>
          </div>
        </section>

        <section className="bg-[#0d0f1a] text-[#eceef6]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-4 py-16 sm:px-6">
            <h2 className="max-w-xl text-4xl font-bold tracking-tight">Send yourself a test invoice.</h2>
            <ButtonLink href="/register" className="px-6 text-lg focus-visible:outline-white">Create an account</ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** The product in one picture: money goes straight across, Stargate only reads. */
function SettlementPath() {
  return (
    <figure className="rounded-card border border-line bg-surface p-5 sm:p-8">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <Wallet title="Customer’s wallet" detail="Signs the payment" />
        <div aria-hidden="true" className="relative w-20 sm:w-28">
          <div className="h-[3px] bg-mint" />
          <svg viewBox="0 0 12 16" className="absolute -right-px top-1/2 h-4 w-3 -translate-y-1/2"><path d="m2 2 8 6-8 6" fill="none" strokeWidth="3" className="stroke-mint" /></svg>
        </div>
        <Wallet title="Your wallet" detail="Receives USDC" />
      </div>
      <p className="mt-3 text-center font-bold text-ok">USDC goes straight across</p>
      <div aria-hidden="true" className="mx-auto mt-2 h-10 w-0 border-l-2 border-dashed border-control" />
      <div className="mx-auto max-w-xs rounded-card border-2 border-dashed border-control p-4 text-center">
        <div className="flex justify-center"><Logo /></div>
        <p className="text-sm text-muted">Reads the public ledger, matches the payment to your invoice and sends your webhook. Never touches the money.</p>
      </div>
    </figure>
  );
}

function Wallet({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex h-full flex-col justify-center rounded-card bg-[#0d0f1a] p-3 text-[#eceef6] dark:bg-[#242a42] sm:p-4">
      <p className="font-bold leading-tight">{title}</p>
      <p className="mt-1 text-sm text-[#b9bed2]">{detail}</p>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="relative">
      <span aria-hidden="true" className="absolute -left-[3.1rem] top-0 flex size-8 items-center justify-center rounded-full bg-primary font-bold text-white">{n}</span>
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="mt-2 max-w-2xl text-muted">{children}</p>
    </li>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return <div className="border-t border-line py-5"><dt className="text-lg font-bold">{term}</dt><dd className="mt-1 text-muted">{children}</dd></div>;
}

function Question({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
        {q}
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 transition-transform group-open:rotate-45"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" /></svg>
      </summary>
      <p className="max-w-2xl pb-5 text-muted">{children}</p>
    </details>
  );
}
