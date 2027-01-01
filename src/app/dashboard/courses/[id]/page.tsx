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

/** The tutor's side: may I teach? */
export default function TutorCoursePage() {
  const { id } = useParams<{ id: string }>();
  const [urgent, setUrgent] = useState(false);
  const { data, missing, error, offline, now, reload } = useJob(id, urgent);
  return (
    <div className="max-w-2xl space-y-5">
      <Link href="/dashboard/courses" className="inline-block text-link underline underline-offset-4">All courses</Link>
      {data ? <Ready view={data} offline={offline} now={now} onBusy={setUrgent} />
        : missing ? <h1 className="text-3xl font-bold tracking-tight">Course not found</h1>
        : error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading course" />}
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
      {job.status === 'waiting' && !job.problem && <Light tone="off" title="Don’t teach yet"><p>Your student hasn’t locked the {price}. This turns green when they do.</p></Light>}
      {job.problem && <Light tone="wait" title="Don’t teach"><p>Money was locked from a wallet that failed a required check. Give it back, then create a new course and ask your student to use another wallet.</p></Light>}
      {job.status === 'locked' && (late
        ? <Light tone="wait" title="The time to teach is over"><p>Your student can take the money back at any moment. Ask them to approve it if you taught the lessons.</p></Light>
        : doubt || !job.safe_to_start ? <Light tone="wait" title="Wait. We can’t check the money right now."><p>At our last check, {price} was locked. This turns green again when we can see it.</p></Light>
        : <Light tone="on" title={`${price} is locked for you. Start teaching.`}><p>Finish the lessons by <strong>{formatDate(job.deliver_by!)}</strong>, and say so here. After that your student can take the money back.</p></Light>)}
      {job.status === 'delivered' && <Light tone={doubt ? 'wait' : 'on'} title={doubt ? 'Lessons finished' : 'Lessons finished. The money is still locked for you.'}><p>You are paid when your student approves, or on {formatDate(job.review_ends!)} if they say nothing.</p></Light>}
      {job.status === 'disputed' && <Light tone="wait" title="Your student disagrees"><p>The referee decides by {formatDate(job.referee_ends!)}. The money stays locked until then.</p></Light>}
      {job.status === 'settled' && <Light tone={owed ? 'wait' : won ? 'on' : 'off'} title={owed ? 'Your money hasn’t arrived yet' : won ? `You were paid ${price}` : 'This course is finished'}><p>{settledText(job)}</p></Light>}
      <Freshness job={job} doubt={doubt} />
      {owed && <Notice tone="warn" title={`${money(job.freelancer_due)} is waiting for you`}>Your wallet couldn’t receive it. Make sure it accepts USDC, then try again.</Notice>}
      {job.status === 'waiting' && !job.problem && <div className="rounded-card border border-line bg-surface px-5"><CopyValue label="Send this link to your student, or whoever pays" value={job.job_url} copy="Copy link" /></div>}
      <Steps role="freelancer" view={view} stepper={stepper} asks={[
        ...(job.status === 'locked' && !late ? [{ action: 'deliver' as const, label: 'I’ve taught every lesson', title: 'Tell your student it’s finished?', body: `Only say so once every lesson is done. They then have ${Math.round(job.review_secs / 86_400)} days to object. Use the wallet this course pays out to.` }] : []),
        ...overdue(job, now),
        ...(job.problem || ['locked', 'delivered', 'disputed'].includes(job.status) ? [{ action: 'refund' as const, label: 'Give the money back', variant: 'quiet' as const, title: `Give ${price} back?`, body: 'All of it returns to your student and the course ends. This can’t be undone.' }] : []),
      ]} />
      <Terms {...view} role="freelancer" />
    </>
  );
}
