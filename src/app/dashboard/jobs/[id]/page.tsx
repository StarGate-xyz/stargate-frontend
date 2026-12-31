'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Freshness, isZero, Light, money, overdue, settledText, Steps, Terms } from '@/components/job/parts';
import { useJob } from '@/components/job/use-job';
import { useStep } from '@/components/job/use-step';
import { CopyValue, LoadError, Loading, Notice } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { doubtful, past } from '@/lib/job-state';
import type { JobView } from '@/lib/types';

/** The freelancer's side: may I start? */
export default function FreelancerJobPage() {
  const { id } = useParams<{ id: string }>();
  const [urgent, setUrgent] = useState(false);
  const { data, missing, error, offline, now, reload } = useJob(id, urgent);
  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/jobs" className="inline-block text-link underline underline-offset-4">All jobs</Link>
      {data ? <Ready view={data} offline={offline} now={now} onBusy={setUrgent} />
        : missing ? <h1 className="text-3xl font-bold tracking-tight">Job not found</h1>
        : error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading job" />}
    </div>
  );
}

function Ready({ view, offline, now, onBusy }: { view: JobView; offline: boolean; now: number | undefined; onBusy: (busy: boolean) => void }) {
  const { job } = view;
  const stepper = useStep(view, 'freelancer');
  const sent = stepper.step.kind === 'sent';
  const [wasSent, setWasSent] = useState(sent);
  if (wasSent !== sent) { setWasSent(sent); onBusy(sent); }
  const price = money(job.amount_usdc);
  const late = past(job.deliver_by, now);
  const doubt = doubtful(job, now, offline);
  const owed = !isZero(job.freelancer_due);
  const won = job.outcome === 'approved' || job.outcome === 'silence';
  return (
    <>
      {job.status === 'waiting' && !job.problem && <Light tone="off" title="Don’t start yet"><p>Your client hasn’t locked the {price}. This turns green when they do.</p></Light>}
      {job.problem && <Light tone="wait" title="Don’t start"><p>Money was locked from a wallet that failed a required check. Give it back, then create a new job and ask your client to use another wallet.</p></Light>}
      {job.status === 'locked' && (late
        ? <Light tone="wait" title="The time to deliver is over"><p>Your client can take the money back at any moment. Ask them to approve it if you delivered.</p></Light>
        : doubt || !job.safe_to_start ? <Light tone="wait" title="Wait. We can’t check the money right now."><p>At our last check, {price} was locked. This turns green again when we can see it.</p></Light>
        : <Light tone="on" title={`${price} is locked for you. Start.`}><p>Deliver by <strong>{formatDate(job.deliver_by!)}</strong>, and say so here. After that your client can take it back.</p></Light>)}
      {job.status === 'delivered' && <Light tone={doubt ? 'wait' : 'on'} title={doubt ? 'Delivered' : 'Delivered. The money is still locked for you.'}><p>You are paid when your client approves, or on {formatDate(job.review_ends!)} if they say nothing.</p></Light>}
      {job.status === 'disputed' && <Light tone="wait" title="Your client disagrees"><p>The referee decides by {formatDate(job.referee_ends!)}. The money stays locked until then.</p></Light>}
      {job.status === 'settled' && <Light tone={owed ? 'wait' : won ? 'on' : 'off'} title={owed ? 'Your money hasn’t arrived yet' : won ? `You were paid ${price}` : 'This job is finished'}><p>{settledText(job)}</p></Light>}
      <Freshness job={job} doubt={doubt} />
      {owed && <Notice tone="warn" title={`${money(job.freelancer_due)} is waiting for you`}>Your wallet couldn’t receive it. Make sure it accepts USDC, then try again.</Notice>}
      {job.status === 'waiting' && !job.problem && <div className="rounded-card border border-line bg-surface px-5"><CopyValue label="Send this link to your client" value={job.job_url} copy="Copy link" /></div>}
      <Steps role="freelancer" view={view} stepper={stepper} asks={[
        ...(job.status === 'locked' && !late ? [{ action: 'deliver' as const, label: 'I’ve delivered', title: 'Tell your client it’s done?', body: `Send them the work first. They then have ${Math.round(job.review_secs / 86_400)} days to check it. Use the wallet this job pays out to.` }] : []),
        ...overdue(job, now),
        ...(job.problem || ['locked', 'delivered', 'disputed'].includes(job.status) ? [{ action: 'refund' as const, label: 'Give the money back', variant: 'quiet' as const, title: `Give ${price} back?`, body: 'All of it returns to your client and the job ends. This can’t be undone.' }] : []),
      ]} />
      <Terms {...view} role="freelancer" />
    </>
  );
}
