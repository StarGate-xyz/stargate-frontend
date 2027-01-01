'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Logo } from '@/components/brand';
import { Freshness, isZero, Light, money, overdue, settledText, Steps, Terms } from '@/components/job/parts';
import { useJob } from '@/components/job/use-job';
import { useStep } from '@/components/job/use-step';
import { LoadError, Loading, Notice, TestnetTag } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { doubtful, past } from '@/lib/job-state';
import type { JobView } from '@/lib/types';

/** The link a tutor sends: what the student, or whoever pays for them, locks and later approves. */
export function StudentCourse({ id }: { id: string }) {
  const [urgent, setUrgent] = useState(false);
  const { data, missing, error, offline, now, reload } = useJob(id, urgent);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-3">
      <header className="flex items-center justify-between"><Logo />{data?.network.name === 'testnet' && <TestnetTag />}</header>
      <main id="main" className="flex-1 py-5 sm:py-10">
        {data ? <Ready view={data} offline={offline} now={now} onBusy={setUrgent} /> : missing ? (
          <><h1 className="text-3xl font-bold tracking-tight">Course not found</h1><p className="mt-3 text-muted">This link doesn’t match any course. Check that you copied all of it, or ask for a new one.</p></>
        ) : error ? <><h1 className="mb-4 text-3xl font-bold tracking-tight">Course</h1><LoadError message={error} onRetry={reload} /></>
          : <><h1 className="sr-only">Course</h1><Loading label="Loading course" /></>}
      </main>
      <footer className="py-4 text-sm text-muted">
        Locked money sits in a public contract, not with Stargate. Only the rules above can move it. <Link href="/terms" className="underline underline-offset-4">Terms</Link>
      </footer>
    </div>
  );
}

function Ready({ view, offline, now, onBusy }: { view: JobView; offline: boolean; now: number | undefined; onBusy: (busy: boolean) => void }) {
  const { job } = view;
  const stepper = useStep(view, 'client');
  const sent = stepper.step.kind === 'sent';
  // Set while rendering, as React recommends for state that follows other state.
  const [wasSent, setWasSent] = useState(sent);
  if (wasSent !== sent) { setWasSent(sent); onBusy(sent); }
  const name = job.freelancer_name;
  const price = money(job.amount_usdc);
  const late = past(job.deliver_by, now);
  const doubt = doubtful(job, now, offline);
  const approve = { action: 'approve' as const, label: `Approve and pay ${price}`, title: `Pay ${name} now?`, body: `${price} goes to ${name} in a few seconds. This can’t be undone.` };
  return (
    <div className="space-y-5">
      {job.status === 'waiting' && !job.problem && (
        <Light tone="off" title={`Lock ${price} so ${name} can start teaching`}><p>Your money stays locked until you’ve had the lessons. {name} gets it when you approve. If they’re not finished in {job.deliver_days} {job.deliver_days === 1 ? 'day' : 'days'}, you take it back.</p></Light>
      )}
      {job.problem && <Light tone="wait" title="This payment can’t be used"><p>The wallet that locked it did not pass a required check, so {name} was told not to teach yet. The money can only come back to you: {name} can return it now, or you can take it back {late ? 'yourself' : <>after {formatDate(job.deliver_by!)}</>}.</p></Light>}
      {job.status === 'locked' && (late
        ? <Light tone="wait" title="The lessons weren’t finished in time"><p>You can take your {price} back, or still approve it.</p></Light>
        : doubt ? <Light tone="wait" title="We can’t check the money right now"><p>At our last check, {price} was locked.</p></Light>
        : <Light tone="on" title={`${price} is locked. ${name} can start teaching.`}><p>{name} has until {formatDate(job.deliver_by!)} to finish the lessons.</p></Light>)}
      {job.status === 'delivered' && (
        <Light tone="wait" title={`${name} says the lessons are finished`}><p>Did you get them all? Answer by <strong>{formatDate(job.review_ends!)}</strong>. If you say nothing until then, {name} is paid.</p></Light>
      )}
      {job.status === 'disputed' && <Light tone="wait" title="The referee is deciding"><p>They have until {formatDate(job.referee_ends!)}. You can still approve and pay in full.</p></Light>}
      {job.status === 'settled' && <Light tone={!isZero(job.client_due) ? 'wait' : isZero(job.freelancer_due) && ['approved', 'silence'].includes(job.outcome ?? '') ? 'on' : 'off'} title="This course is finished"><p>{settledText(job)}</p></Light>}
      <Freshness job={job} doubt={doubt} />
      {!isZero(job.client_due) && <Notice tone="warn" title={`${money(job.client_due)} is waiting for you`}>Your wallet couldn’t receive it. Make sure it accepts USDC, then try again.</Notice>}
      <Steps role="client" view={view} stepper={stepper} asks={[
        ...(job.status === 'waiting' && !job.problem ? [{ action: 'lock' as const, label: `Lock ${price}`, title: `Lock ${price}?`, body: `The money leaves your wallet now and waits in the contract. ${name} can’t touch it until you approve, or until you stay silent for ${Math.round(job.review_secs / 86_400)} days after the lessons are marked finished.` }] : []),
        ...((job.status === 'locked' || job.problem) && late ? [{ action: 'reclaim' as const, label: `Take ${price} back`, title: 'Take the money back?', body: `${price} returns to your wallet and the course ends.` }] : []),
        ...overdue(job, now),
        ...(['locked', 'delivered', 'disputed'].includes(job.status) ? [{ ...approve, variant: job.status === 'delivered' ? 'primary' as const : 'secondary' as const }] : []),
        ...(job.status === 'delivered' && !past(job.review_ends, now) ? [{ action: 'dispute' as const, label: 'Something is wrong', variant: 'secondary' as const, title: 'Ask the referee?', body: `Talk to ${name} first if you can. This stops the payment and asks the referee to decide who gets what within 30 days.` }] : []),
      ]} />
      <Terms {...view} role="client" />
    </div>
  );
}

