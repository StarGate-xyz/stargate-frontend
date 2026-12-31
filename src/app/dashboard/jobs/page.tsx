'use client';

import Link from 'next/link';
import { useState } from 'react';
import { money } from '@/components/job/parts';
import { Button, ButtonLink, LoadError, Loading, Notice, Tag } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Job } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';

type Page = { jobs: Job[]; next_cursor: string | null };

const LABELS: Record<Job['status'], [string, string]> = {
  waiting: ['Don’t start yet', 'bg-sunken text-muted'], locked: ['Open to check', 'bg-warn-tint text-warn'], delivered: ['Client is checking', 'bg-warn-tint text-warn'],
  disputed: ['Referee deciding', 'bg-warn-tint text-warn'], settled: ['Finished', 'bg-sunken text-muted'],
};

/** This list doesn't refresh, so it never says "start". Only the job's own page does. */
function Status({ job }: { job: Job }) {
  const [label, look] = job.safe_to_start ? ['Money locked', 'bg-ok-tint text-ok'] : LABELS[job.status];
  return <Tag className={look}>{label}</Tag>;
}

export default function JobsPage() {
  const { data, error, reload } = useApi<Page>('/jobs');
  const [more, setMore] = useState<Page>();
  const action = useAction();
  const jobs = [...(data?.jobs ?? []), ...(more?.jobs ?? [])];
  const cursor = more ? more.next_cursor : data?.next_cursor;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Jobs</h1>
        <ButtonLink href="/dashboard/jobs/new">New job</ButtonLink>
      </div>
      {!data ? (error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading jobs" />) : !jobs.length ? (
        <Notice title="No jobs yet" action={<ButtonLink href="/dashboard/jobs/new" variant="secondary">Create your first job</ButtonLink>}>Send a client the link. When they lock the price, your light turns green and you can start.</Notice>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/dashboard/jobs/${j.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-sunken">
                <span className="min-w-0"><span className="block truncate font-semibold">{j.title}</span><span className="block text-sm text-muted">{money(j.amount_usdc)} · {formatDate(j.created_at)}</span></span>
                {j.problem ? <Tag className="bg-bad-tint text-bad">Don’t start</Tag> : <Status job={j} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {action.error && <Notice tone="bad">{action.error}</Notice>}
      {cursor && <Button variant="secondary" busy={action.busy} onClick={() => void action.run(async () => {
        const page = await api<Page>(`/jobs?cursor=${encodeURIComponent(cursor)}`);
        setMore((m) => ({ jobs: [...(m?.jobs ?? []), ...page.jobs], next_cursor: page.next_cursor }));
      })}>Load more</Button>}
    </div>
  );
}
