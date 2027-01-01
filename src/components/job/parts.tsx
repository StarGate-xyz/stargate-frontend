'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button, Dialog, ExternalLink, Notice, Spinner } from '@/components/ui';
import { formatUsdc } from '@/lib/amount';
import { explorerAccount, explorerContract, formatDate, shorten } from '@/lib/format';
import { past } from '@/lib/job-state';
import { savedPractice, type PracticeRole } from '@/lib/practice';
import type { Job, JobAction, JobView } from '@/lib/types';
import { preloadWallets, WALLET_NAMES } from '@/lib/wallets';
import type { JobWallet, Stepper } from './use-step';

const NAMES: Record<JobWallet, string> = { ...WALLET_NAMES, practice: 'your practice wallet' };

export const money = (usdc: string) => `$${formatUsdc(usdc)}`;
export const isZero = (usdc: string) => !/[1-9]/.test(usdc);

const LIGHTS = {
  off: { box: 'border-line bg-sunken', lamp: 'bg-control' },
  on: { box: 'border-ok bg-ok-tint', lamp: 'bg-ok' },
  wait: { box: 'border-warn bg-warn-tint', lamp: 'bg-warn' },
};

/** The one thing to know, big enough to read across a room. The words carry it; the colour only helps. */
export function Light({ tone, title, children }: { tone: keyof typeof LIGHTS; title: ReactNode; children?: ReactNode }) {
  return (
    <section aria-live="polite" data-light={tone} className={`rounded-card border-2 p-6 sm:p-8 ${LIGHTS[tone].box}`}>
      <span aria-hidden="true" className={`block size-10 rounded-full ${LIGHTS[tone].lamp}`} />
      <h1 className="mt-4 break-words text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {children && <div className="mt-3 space-y-2 text-lg">{children}</div>}
    </section>
  );
}

export function Terms({ job, network, role }: JobView & { role: PracticeRole }) {
  const rows: [string, ReactNode][] = [
    ['Course', job.title],
    ['Price', `${money(job.amount_usdc)}, paid in USDC`],
    ['Tutor', job.freelancer_name],
    ['Paid to', <><ExternalLink href={explorerAccount(job.freelancer, network.name)} className="break-all font-mono text-sm">{job.freelancer}</ExternalLink>{role === 'client' && <span className="mt-1 block text-sm text-muted">We don’t check names. If you’re not sure who sent this link, ask {job.freelancer_name} to confirm this address.</span>}</>],
    ['Time to teach', job.deliver_by ? `Until ${formatDate(job.deliver_by)}` : `${job.deliver_days} ${job.deliver_days === 1 ? 'day' : 'days'} from when the money is locked`],
    ['Time to object', `${Math.round(job.review_secs / 86_400)} days after the tutor says the lessons are finished`],
    ['If you disagree', <>A referee decides who gets what within 30 days. If they don’t, it is split in half. <span className="break-all font-mono text-sm">{shorten(job.referee)}</span></>],
    ['Where the money waits', <ExternalLink key="contract" href={explorerContract(job.contract_id, network.name)} className="break-all font-mono text-sm">{job.contract_id}</ExternalLink>],
    ...(network.name === 'testnet' ? [['Network', 'Stellar testnet. Not real money.'] as [string, ReactNode]] : []),
  ];
  return (
    <dl className="divide-y divide-line rounded-card border border-line bg-surface px-5">
      {rows.map(([label, value]) => <div key={label} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr]"><dt className="text-muted">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
    </dl>
  );
}

/** What happened to the money, for either side. */
export function settledText(job: Job): string {
  const [to, all] = [job.to_freelancer ?? '0', money(job.amount_usdc)];
  // Settled is not the same as received: a wallet that can't take USDC leaves its share in the contract.
  const freelancer = isZero(job.freelancer_due) ? `went to ${job.freelancer_name}` : `belongs to ${job.freelancer_name}, whose wallet couldn’t receive it yet`;
  const client = isZero(job.client_due) ? 'went back to the student' : 'belongs to the student, whose wallet couldn’t receive it yet';
  switch (job.outcome) {
    case 'approved': return `The student approved the lessons. ${all} ${freelancer}.`;
    case 'silence': return `The student didn’t object in time, so ${all} ${freelancer}.`;
    case 'refunded': return `${job.freelancer_name} gave the money back. ${all} ${client}.`;
    case 'not_delivered': return `The lessons weren’t finished in time, so ${all} ${client}.`;
    case 'refereed': return `The referee gave ${money(to)} to ${job.freelancer_name} and the rest to the student.`;
    case 'referee_silent': return 'The referee didn’t decide in time, so the money was split in half.';
    default: return '';
  }
}

/** Who has to sign. Steps that aren't listed can be sent by anyone. */
const SIGNER: Partial<Record<JobAction, 'client' | 'freelancer'>> = { approve: 'client', dispute: 'client', reclaim: 'client', deliver: 'freelancer', refund: 'freelancer' };

type Ask = { action: JobAction; label: string; title: string; body: ReactNode; variant?: 'primary' | 'secondary' | 'quiet' };

/** Buttons for the steps open right now. Each one first says what it does, then asks for a signature. */
export function Steps({ view, stepper, asks, role }: { view: JobView; stepper: Stepper; asks: Ask[]; role: PracticeRole }) {
  const { step, problem, start, confirm, stop } = stepper;
  const [asking, setAsking] = useState<Ask>();
  useEffect(preloadWallets, []);
  if (step.kind === 'sent') return <Notice title={<span className="flex items-center gap-2"><Spinner />Sent. Waiting for the network…</span>}>This usually takes a few seconds. The page updates by itself.</Notice>;
  if (step.kind === 'ready') {
    return (
      <section aria-labelledby="confirm" className="rounded-card border border-line bg-surface p-5">
        <h2 id="confirm" className="text-xl font-bold">One more step in {NAMES[step.wallet]}</h2>
        <p className="mt-2 text-muted">Signing as <span className="font-mono text-sm text-ink">{shorten(step.signer)}</span>. {NAMES[step.wallet]} opens again so you can check and sign.</p>
        <Button className="mt-5 w-full" onClick={() => void confirm(view)}>Sign</Button>
        <Button variant="quiet" className="mt-2 w-full" onClick={() => stop()}>Cancel</Button>
      </section>
    );
  }
  // Only offered when it can do the step: a job locked from a real wallet needs that wallet.
  const party = asking && SIGNER[asking.action];
  const practice = view.network.name === 'testnet' && asking !== undefined && (!party || view.job[party] === savedPractice(role));
  const working = step.kind === 'idle' ? undefined : step;
  const pick = (wallet: JobWallet) => { const { action } = asking!; setAsking(undefined); void start(view, action, wallet); };
  return (
    <div className="space-y-4">
      {problem && <Notice tone="bad" title={problem.title} action={problem.link && <ExternalLink href={problem.link.href} className="font-semibold">{problem.link.label}</ExternalLink>}>{problem.body}</Notice>}
      <div className="space-y-3">
        {asks.map((ask) => (
          <Button key={ask.action} variant={ask.variant} className="w-full text-lg" busy={working?.action === ask.action} disabled={Boolean(working)} onClick={() => setAsking(ask)}>{ask.label}</Button>
        ))}
      </div>
      {working && <p role="status" className="text-sm text-muted">{working.kind === 'preparing' ? 'Getting it ready…' : working.wallet === 'practice' ? 'Getting your practice wallet and its test money. This can take half a minute…' : `Continue in ${NAMES[working.wallet]}…`}</p>}
      <Dialog open={Boolean(asking)} title={asking?.title ?? ''} onClose={() => setAsking(undefined)}>
        <div className="text-muted">{asking?.body}</div>
        <div className="mt-6 space-y-3">
          {practice && <Button className="w-full" onClick={() => pick('practice')}>Try it with a practice wallet</Button>}
          <Button variant={practice ? 'secondary' : 'primary'} className="w-full" onClick={() => pick('freighter')}>Continue with Freighter</Button>
          <Button variant="secondary" className="w-full" onClick={() => pick('albedo')}>Continue with Albedo</Button>
        </div>
        <p className="mt-3 text-sm text-muted">{practice && 'The practice wallet uses free test money and needs nothing installed. '}Freighter is a browser extension. Albedo opens in a new window and needs no install.</p>
      </Dialog>
    </div>
  );
}

/** Steps anyone may take once time is up. They usually happen by themselves. */
export function overdue(job: Job, now: number | undefined): Ask[] {
  if (job.status === 'delivered' && past(job.review_ends, now)) return [{ action: 'claim', label: 'Pay out now', title: 'Pay out now?', body: `The time to object is over. ${money(job.amount_usdc)} goes to ${job.freelancer_name}.` }];
  if (job.status === 'disputed' && past(job.referee_ends, now)) return [{ action: 'split', label: 'Split the money', title: 'Split the money?', body: 'The referee didn’t decide in time. Each side gets half.' }];
  if (job.status === 'settled' && !(isZero(job.freelancer_due) && isZero(job.client_due))) return [{ action: 'withdraw', label: 'Try paying it again', title: 'Try again?', body: 'The money can only go to the side it belongs to.', variant: 'secondary' }];
  return [];
}

/** Shown when what is on screen may be out of date. Someone could start teaching because of it. */
export function Freshness({ job, doubt }: { job: Job; doubt: boolean }) {
  if (!doubt) return null;
  return <Notice tone="warn" title="This may be out of date">{job.synced_at ? `We last checked the money on ${formatDate(job.synced_at)}. ` : ''}We keep trying. Don’t teach or pay anything because of this page until this message is gone.</Notice>;
}
