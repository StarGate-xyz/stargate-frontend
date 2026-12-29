import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from '@/components/brand';
import { Code } from '@/components/code';
import { CopyValue, ExternalLink } from '@/components/ui';
import { appUrl } from '@/lib/env';
import { createInvoice, EVENT_BODY, HANDLER_NODE, VERIFY_NODE, VERIFY_PYTHON } from '@/lib/snippets';

export const metadata: Metadata = { title: 'Docs', description: 'Create USDC invoices, verify webhooks and get testnet USDC.' };

const TESTNET_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const SECTIONS = [
  ['quickstart', 'Quickstart'], ['testnet-usdc', 'Get testnet USDC'], ['invoices', 'Invoices'], ['idempotency', 'Idempotency'],
  ['webhooks', 'Webhooks'], ['verify', 'Verify a signature'], ['unmatched', 'Payments that don’t match'], ['errors', 'Errors'],
] as const;

const C = ({ children }: { children: ReactNode }) => <code className="break-words rounded bg-sunken px-1 py-0.5 font-mono text-[0.875em]">{children}</code>;

export default function DocsPage() {
  const app = appUrl();
  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-14">
        <nav aria-label="On this page" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex flex-wrap gap-x-5 lg:block">
            {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-ink hover:underline lg:min-h-9">{label}</a></li>)}
          </ul>
        </nav>
        <main id="main" className="max-w-3xl space-y-14 [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:space-y-1">
          <div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Docs</h1>
            <p className="mt-4 text-lg text-muted">Everything here runs on Stellar testnet. The base URL is <C>{app}/api/v1</C>.</p>
          </div>

          <Section id="quickstart" title="Quickstart">
            <ol>
              <li><a href="/register" className="text-link underline underline-offset-4">Create an account</a> and save your recovery code.</li>
              <li>In Settings, set the Stellar address that should receive your USDC. It needs a <a href="#testnet-usdc" className="text-link underline underline-offset-4">USDC trustline</a>.</li>
              <li>In Developers, create an API key. It starts with <C>sk_test_</C>. Keep it on your server.</li>
              <li>Create an invoice and send your customer to its <C>payment_url</C>.</li>
              <li>Wait for the <C>invoice.paid</C> webhook before you deliver anything.</li>
            </ol>
            <Code label="Create an invoice">{createInvoice(app)}</Code>
          </Section>

          <Section id="testnet-usdc" title="Get testnet USDC">
            <p>You need a wallet, a little test XLM for fees, and test USDC. All of it is free. It takes about five minutes.</p>
            <ol>
              <li>Install <ExternalLink href="https://www.freighter.app">Freighter</ExternalLink> and create a wallet. Use a new one, not a wallet that holds real money.</li>
              <li>In Freighter, switch the network to <strong>Test Net</strong>.</li>
              <li>Fund the account with test XLM. Freighter offers this on an empty testnet account. You can also paste your address into <ExternalLink href="https://lab.stellar.org/account/fund">Friendbot in Stellar Lab</ExternalLink>.</li>
              <li>Add USDC. In Freighter, open the asset list, choose to add an asset manually and use the code <C>USDC</C> with the issuer below. This creates the trustline.</li>
              <li>Go to the <ExternalLink href="https://faucet.circle.com">Circle faucet</ExternalLink>, choose USDC on Stellar testnet, and send some to your address.</li>
            </ol>
            <div className="rounded-card border border-line bg-surface px-4"><CopyValue label="Testnet USDC issuer" value={TESTNET_ISSUER} copy="Copy issuer" /></div>
            <p className="text-muted">Merchants need steps 1 to 4 to receive payments. Payers need all five. Use two different accounts to try a payment from start to finish.</p>
          </Section>

          <Section id="invoices" title="Invoices">
            <p>Send your API key as <C>Authorization: Bearer sk_test_…</C>. Amounts are always strings with up to 7 decimals, never JSON numbers. Times are ISO 8601 in UTC.</p>
            <Table label="Invoice endpoints" head={['Request', 'What it does']} rows={[
              [<C key="1">POST /invoices</C>, 'Creates an invoice. 409 PAYOUT_ADDRESS_REQUIRED until you set a payout address.'],
              [<C key="2">GET /invoices</C>, <>Lists invoices, newest first. Filter with <C>status</C> and <C>q</C>, page with <C>limit</C> (up to 100) and <C>cursor</C>.</>],
              [<C key="3">GET /invoices/:id</C>, 'Returns the invoice and every payment that arrived for it.'],
              [<C key="4">POST /invoices/:id/cancel</C>, <>Asks to cancel. The invoice stays <C>pending</C> with <C>cancelling: true</C> until we know no payment was on its way, usually under a minute. It then becomes <C>cancelled</C>, or <C>paid</C> if one was.</>],
            ]} />
            <h3 className="text-lg font-bold">Fields when creating</h3>
            <Table label="Invoice fields" head={['Field', 'Rules']} rows={[
              [<C key="1">amount_usdc</C>, 'Required. A string such as "12.50".'],
              [<C key="2">description</C>, 'Optional, up to 500 characters. The payer sees it.'],
              [<C key="3">reference</C>, 'Optional, up to 100 characters. Your own order number.'],
              [<C key="4">expires_in_minutes</C>, 'Optional, 5 to 43200. The default is 60.'],
            ]} />
            <p>The status is <C>pending</C>, <C>paid</C>, <C>expired</C> or <C>cancelled</C>. An invoice can stay <C>pending</C> for a moment after <C>expires_at</C>, while we make sure no payment landed in time.</p>
          </Section>

          <Section id="idempotency" title="Idempotency">
            <p>Send an <C>Idempotency-Key</C> header when you create an invoice, such as your order number. If the connection drops, repeat the same request with the same key and you get the original invoice back, not a second one.</p>
            <p>Using a key again with different details returns <C>409 IDEMPOTENCY_CONFLICT</C>.</p>
          </Section>

          <Section id="webhooks" title="Webhooks">
            <p>Add an endpoint in Developers and choose from <C>invoice.paid</C>, <C>invoice.expired</C> and <C>invoice.cancelled</C>. It must use https and be reachable from the internet.</p>
            <Code label="Example event">{EVENT_BODY}</Code>
            <ul>
              <li>Answer with any 2xx status. Redirects count as failures.</li>
              <li>Failed deliveries are retried with growing pauses for about a day. After that you can retry them from the dashboard.</li>
              <li>An event can arrive more than once. Treat <C>data.invoice_id</C> plus <C>type</C> as its identity and ignore repeats.</li>
              <li><C>X-Stargate-Delivery</C> holds the delivery ID, which helps when you compare logs.</li>
              <li>“Send test” in the dashboard queues a <C>webhook.test</C> event.</li>
            </ul>
          </Section>

          <Section id="verify" title="Verify a signature">
            <p>Anyone can send a request to your endpoint, so check every one. The header looks like this:</p>
            <Code label="Signature header">{'X-Stargate-Signature: t=1798452904,v1=5f2b…,v1=9ac1…'}</Code>
            <p>Each <C>v1</C> is the HMAC-SHA256, in hex, of <C>{'<t>.<raw body>'}</C> using a signing secret. For 24 hours after you rotate the secret there are two, one for each secret. Use the raw body: parsing and re-encoding the JSON changes the bytes. Reject old timestamps so a captured request can’t be replayed later.</p>
            <Code label="verify.js">{VERIFY_NODE}</Code>
            <Code label="Express handler">{HANDLER_NODE}</Code>
            <Code label="verify.py">{VERIFY_PYTHON}</Code>
            <p>If a secret has leaked, don’t rotate it, because the old one keeps working for a day. Delete the endpoint and add it again.</p>
          </Section>

          <Section id="unmatched" title="Payments that don’t match">
            <p>Payers can send money without using checkout, so a payment can reach your account and still not settle its invoice. The invoice lists it with an <C>outcome</C>:</p>
            <Table label="Payment outcomes" head={['Outcome', 'What happened']} rows={[
              [<C key="1">matched</C>, 'Right amount, on time. The invoice is paid.'],
              [<C key="2">amount_mismatch</C>, 'The amount was too low or too high.'],
              [<C key="3">late</C>, 'It landed after the invoice expired.'],
              [<C key="4">not_pending</C>, 'The invoice was already paid or cancelled. Often a double payment.'],
              [<C key="5">sender_blocked</C>, 'The compliance check blocks the sending address.'],
            ]} />
            <p>In every case the money is in your account. Refunds are sent from your own wallet.</p>
          </Section>

          <Section id="errors" title="Errors">
            <Code label="Error response">{'{ "error": { "code": "INVOICE_NOT_FOUND", "message": "That invoice does not exist." } }'}</Code>
            <p>Rely on <C>code</C>. The message is for people and may change. Invalid input returns <C>400 VALIDATION_FAILED</C>. After a <C>503</C>, wait a moment and try again.</p>
          </Section>
        </main>
      </div>
      <SiteFooter />
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="space-y-5"><h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>{children}</section>;
}

function Table({ label, head, rows }: { label: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <table aria-label={label} className="w-full border-y border-line text-left">
      <thead className="max-sm:sr-only"><tr>{head.map((h) => <th key={h} scope="col" className="py-2 pr-4 text-sm font-semibold text-muted">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">
        {rows.map((cells, i) => <tr key={i} className="max-sm:block max-sm:py-3">{cells.map((c, j) => <td key={j} className="py-3 pr-4 align-top max-sm:block max-sm:py-1 sm:first:w-64">{c}</td>)}</tr>)}
      </tbody>
    </table>
  );
}
