'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Freshness, isZero, Light, money, overdue, settledText, Steps, Terms } from '@/components/job/parts';
import { useJob } from '@/components/job/use-job';
import { useStep } from '@/components/job/use-step';
import { CopyValue, LoadError, Loading, Notice } from '@/components/ui';
import { formatDate } from '@/lib/format';
import type { JobView } from '@/lib/types';
import { useNow } from '../../../pay/[id]/use-invoice';

/** The freelancer's side: may I start? */
export default function FreelancerJobPage() {
  const { id } = useParams<{ id: string }>();
  const [urgent, setUrgent] = useState(false);
  const { data, missing, error, offline, reload } = useJob(id, urgent);
  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/jobs" className="text-link underline underline-offset-4">All jobs</Link>
      {data ? <Ready view={data} offline={offline} onBusy={setUrgent} />
        : missing ? <h1 className="text-3xl font-bold tracking-tight">Job not found</h1>
        : error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading job" />}
    </div>
  );
}

function Ready({ view, offline, onBusy }: { view: JobView; offline: boolean; onBusy: (busy: boolean) => void }) {
  const { job } = view;
  const stepper = useStep(view, 'freelancer');
  const now = useNow();
  const sent = stepper.step.kind === 'sent';
  const [wasSent, setWasSent] = useState(sent);
  if (wasSent !== sent) { setWasSent(sent); onBusy(sent); }
  const price = money(job.amount_usdc);
  const late = now !== undefined && job.deliver_by !== null && Date.parse(job.deliver_by) <= now;
  return (
    <>
      {job.status === 'waiting' && !job.problem && <Light tone="off" title="Don’t start yet"><p>Your client hasn’t locked the {price}. This turns green when they do.</p></Light>}
      {job.problem && <Light tone="wait" title="Don’t start"><p>Money was locked from a wallet that failed a required check. Ask your client to use another one, and create a new job.</p></Light>}
      {job.status === 'locked' && (late
        ? <Light tone="wait" title="The time to deliver is over"><p>Your client can take the money back at any moment. Ask them to approve it if you delivered.</p></Light>
        : <Light tone="on" title={`${price} is locked for you. Start.`}><p>Deliver by <strong>{formatDate(job.deliver_by!)}</strong>, and say so here. After that your client can take it back.</p></Light>)}
      {job.status === 'delivered' && <Light tone="on" title="Delivered. The money is still locked for you."><p>You are paid when your client approves, or on {formatDate(job.review_ends!)} if they say nothing.</p></Light>}
      {job.status === 'disputed' && <Light tone="wait" title="Your client disagrees"><p>The referee decides by {formatDate(job.referee_ends!)}. The money stays locked until then.</p></Light>}
      {job.status === 'settled' && <Light tone={job.outcome === 'approved' || job.outcome === 'silence' ? 'on' : 'off'} title={job.outcome === 'approved' || job.outcome === 'silence' ? `You were paid ${price}` : 'This job is finished'}><p>{settledText(job)}</p></Light>}
      <Freshness job={job} offline={offline} now={now} />
      {!isZero(job.freelancer_due) && <Notice tone="warn" title={`${money(job.freelancer_due)} is waiting for you`}>Your wallet couldn’t receive it. Make sure it accepts USDC, then try again.</Notice>}
      {job.status === 'waiting' && !job.problem && <div className="rounded-card border border-line bg-surface px-5"><CopyValue label="Send this link to your client" value={job.job_url} copy="Copy link" /></div>}
      <Steps view={view} stepper={stepper} asks={[
        ...(job.status === 'locked' && !late ? [{ action: 'deliver' as const, label: 'I’ve delivered', title: 'Tell your client it’s done?', body: `Send them the work first. They then have ${Math.round(job.review_secs / 86_400)} days to check it. Use the wallet this job pays out to.` }] : []),
        ...overdue(job, now),
        ...(['locked', 'delivered', 'disputed'].includes(job.status) ? [{ action: 'refund' as const, label: 'Give the money back', variant: 'quiet' as const, title: `Give ${price} back?`, body: 'All of it returns to your client and the job ends. This can’t be undone.' }] : []),
      ]} />
      <Terms {...view} />
    </>
  );
}
