import Link from 'next/link';
import { money } from '@/components/job/parts';
import { Tag } from '@/components/ui';
import { formatDate } from '@/lib/format';
import type { Job } from '@/lib/types';

const LABELS: Record<Job['status'], [string, string]> = {
  waiting: ['Don’t teach yet', 'bg-sunken text-muted'], locked: ['Open to check', 'bg-warn-tint text-warn'], delivered: ['Student is checking', 'bg-warn-tint text-warn'],
  disputed: ['Referee deciding', 'bg-warn-tint text-warn'], settled: ['Finished', 'bg-sunken text-muted'],
};

/** This list doesn't refresh, so it never says "teach". Only the course's own page does. */
function Status({ job }: { job: Job }) {
  const [label, look] = job.safe_to_start ? ['Money locked', 'bg-ok-tint text-ok'] : LABELS[job.status];
  return <Tag className={look}>{label}</Tag>;
}

export function CourseList({ courses }: { courses: Job[] }) {
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-surface">
      {courses.map((c) => (
        <li key={c.id}>
          <Link href={`/dashboard/courses/${c.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-sunken">
            <span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span><span className="block text-sm text-muted">{money(c.amount_usdc)} · {formatDate(c.created_at)}</span></span>
            {c.problem ? <Tag className="bg-bad-tint text-bad">Don’t teach</Tag> : <Status job={c} />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
