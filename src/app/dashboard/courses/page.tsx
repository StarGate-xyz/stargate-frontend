'use client';

import { useState } from 'react';
import { Button, ButtonLink, LoadError, Loading, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import type { Job } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';
import { CourseList } from './course-list';

type Page = { jobs: Job[]; next_cursor: string | null };

export default function CoursesPage() {
  const { data, error, reload } = useApi<Page>('/jobs');
  const [more, setMore] = useState<Page>();
  const action = useAction();
  const jobs = [...(data?.jobs ?? []), ...(more?.jobs ?? [])];
  const cursor = more ? more.next_cursor : data?.next_cursor;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
        <ButtonLink href="/dashboard/courses/new">New course</ButtonLink>
      </div>
      {!data ? (error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading courses" />) : !jobs.length ? (
        <Notice title="No courses yet" action={<ButtonLink href="/dashboard/courses/new" variant="secondary">Create your first course</ButtonLink>}>Send a student the link. When they lock the price, your light turns green and you can start teaching.</Notice>
      ) : (
        <CourseList courses={jobs} />
      )}
      {action.error && <Notice tone="bad">{action.error}</Notice>}
      {cursor && <Button variant="secondary" busy={action.busy} onClick={() => void action.run(async () => {
        const page = await api<Page>(`/jobs?cursor=${encodeURIComponent(cursor)}`);
        setMore((m) => ({ jobs: [...(m?.jobs ?? []), ...page.jobs], next_cursor: page.next_cursor }));
      })}>Load more</Button>}
    </div>
  );
}
