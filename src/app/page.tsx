import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/brand';
import { Code } from '@/components/code';
import { ButtonLink } from '@/components/ui';
import { appUrl } from '@/lib/env';
import { createInvoice } from '@/lib/snippets';

const LINK = 'text-link underline underline-offset-4';
const CONTRACT = 'https://stellar.expert/explorer/testnet/contract/CCO2IEA63JKH5RN6FUWK7VOEHJSEEEAVASA7DU2D66X2DYMMIAA3CG32';

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <h1 className="text-5xl font-bold tracking-[-0.035em] sm:text-6xl lg:text-7xl">Don’t teach until it’s green.</h1>
            <p className="mt-6 max-w-xl text-lg text-muted">For tutors who teach online. Your student locks the full course fee before the first lesson. You see it’s there, you teach, and you’re paid seconds after they approve. If they go quiet, you’re paid anyway.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" className="px-6 text-lg">Create your first course</ButtonLink>
              <ButtonLink href="#rules" variant="secondary" className="px-6 text-lg">Is my money safe?</ButtonLink>
            </div>
            <p className="mt-5 max-w-xl border-l-4 border-warn pl-3 text-sm">Stargate runs on <strong>Stellar testnet</strong> today. Try a whole course with free test money. There is nothing to install.</p>
          </div>
          <TwoLights />
        </section>

        <section aria-labelledby="how" className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[20rem_1fr] lg:py-24">
            <h2 id="how" className="text-4xl font-bold tracking-tight">From “when can we start?” to paid</h2>
            <ol className="relative ml-4 space-y-10 border-l-2 border-line pl-8">
              <Step n={1} title="You send a link">Say what you’ll teach, for how much, and by when. Your light is grey: don’t teach yet.</Step>
              <Step n={2} title="Your student locks the fee">All of it, before the first lesson. A parent can do it for them. The money leaves their wallet and waits in a public contract. Your light turns green.</Step>
              <Step n={3} title="You teach">After the last lesson, press “I’ve taught every lesson”. Your student has 7 days to object.</Step>
              <Step n={4} title="You’re paid">Seconds after they approve, or when the 7 days end without a word from them.</Step>
            </ol>
          </div>
        </section>

        <section aria-labelledby="rules" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="rules" className="max-w-2xl text-4xl font-bold tracking-tight">Who can move the money? The rules, and nobody else.</h2>
          <p className="mt-5 max-w-2xl text-lg text-muted">The fee doesn’t sit with the tutor, and it doesn’t sit with us. It waits in a contract on Stellar with no owner, no pause button and no way to change it. Every ending has a deadline, so it can’t get stuck between you.</p>
          <dl className="mt-10 grid gap-x-16 md:grid-cols-2">
            <Fact term="The student approves">All of it goes to the tutor.</Fact>
            <Fact term="The student says nothing for 7 days after the last lesson">All of it goes to the tutor. Anyone can trigger it.</Fact>
            <Fact term="The tutor never finishes the lessons">Once the time is up, the student takes all of it back.</Fact>
            <Fact term="They disagree">A referee, named before the money is locked, decides who gets what. If the referee stays silent for 30 days, it is split in half.</Fact>
          </dl>
          <p className="mt-8 max-w-2xl text-muted">Don’t take our word for it: <a href={CONTRACT} className={LINK}>look at the contract on Stellar</a> or <a href="https://github.com/StarGate-xyz" className={LINK}>read the code</a>.</p>
        </section>

        <section aria-labelledby="faq" className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[20rem_1fr] lg:py-24">
            <h2 id="faq" className="text-4xl font-bold tracking-tight">Questions</h2>
            <div className="divide-y divide-line border-y border-line">
              <Question q="Can I use it with real money?">Not yet. The contract hasn’t been audited, so Stargate only runs on Stellar’s test network.</Question>
              <Question q="How do I know the green light is true?">The place where the money waits is worked out from the exact terms: the price, your address, the deadlines and the referee. If anything differs, there is nothing at that place and the light stays grey.</Question>
              <Question q="Does my student need a crypto wallet?">For now, yes. On testnet we make a practice wallet in the browser, so you can both try it in a minute. Paying by card isn’t built.</Question>
              <Question q="What if the student is under 18?">A parent or guardian should agree the course and lock the fee from their own wallet. Stargate doesn’t check who tutors are or what they’re qualified to teach, so do that before the first lesson.</Question>
              <Question q="What if we stop halfway?">If you both agree, the tutor can give all of it back, or the student can approve all of it. If you don’t, the referee can split it once the tutor has marked the lessons finished. Short courses keep that risk small.</Question>
              <Question q="Who is the referee?">On testnet, we are. Before real money, it has to be someone independent that both sides accept.</Question>
              <Question q="What can’t it do?">It doesn’t know whether a lesson happened. If a tutor says the course is finished and the student doesn’t answer for 7 days, the tutor is paid, so students should watch for that. It locks one price for the whole course, up to $1,000 and 60 days. For a longer course, use one link per month.</Question>
            </div>
          </div>
        </section>

        <section aria-labelledby="developers" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="developers" className="max-w-xl text-4xl font-bold tracking-tight">Already trust each other? Send a plain invoice.</h2>
            <Link href="/docs" className={`${LINK} inline-flex min-h-11 items-center`}>Full documentation</Link>
          </div>
          <p className="mt-5 max-w-2xl text-lg text-muted">Your student pays straight from their wallet to yours. One request creates the payment link, and a signed webhook tells your server when the ledger has it.</p>
          <div className="mt-8 max-w-3xl"><Code label="Create an invoice">{createInvoice(appUrl())}</Code></div>
        </section>

        <section className="bg-[#14251d] text-[#f3f1e7]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-4 py-16 sm:px-6">
            <h2 className="max-w-xl text-4xl font-bold tracking-tight">Be your own first student.</h2>
            <ButtonLink href="/register" className="px-6 text-lg focus-visible:outline-white">Create your first course</ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** The product in one picture: the same course, before and after the student locks the fee. */
function TwoLights() {
  return (
    <figure aria-label="A course before and after the student locks the fee" className="space-y-4">
      <div className="rounded-card border-2 border-line bg-sunken p-6">
        <div className="flex items-center gap-4"><span aria-hidden="true" className="size-8 shrink-0 rounded-full bg-control" /><p className="text-2xl font-bold tracking-tight">Don’t teach yet</p></div>
        <p className="mt-2 text-muted">Your student hasn’t locked the $200.</p>
      </div>
      <div className="rounded-card border-2 border-ok bg-ok-tint p-6 sm:p-8">
        <div className="flex items-center gap-4"><span aria-hidden="true" className="size-10 shrink-0 rounded-full bg-ok" /><p className="text-3xl font-bold tracking-tight">$200 is locked for you. Start teaching.</p></div>
        <p className="mt-3">Your student can’t take it back while you teach.</p>
      </div>
    </figure>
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
