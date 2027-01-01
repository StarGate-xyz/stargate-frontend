'use client';

import Link from 'next/link';
import { ButtonLink, LoadError, Loading, Notice } from '@/components/ui';
import { formatUsdc } from '@/lib/amount';
import type { Invoice, Job, Stats } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { CourseList } from './courses/course-list';
import { InvoiceTable } from './invoice-table';
import { useMerchant } from './shell';

export default function OverviewPage() {
  const { merchant } = useMerchant();
  const stats = useApi<Stats>('/merchants/me/stats');
  const recent = useApi<{ invoices: Invoice[] }>('/invoices?limit=5');
  const courses = useApi<{ jobs: Job[] }>('/jobs?limit=5');
  const attention = stats.data?.attention_count ?? 0;
  const ready = Boolean(merchant.stellar_address);
  const hasInvoice = Boolean(recent.data?.invoices.length);
  const hasCourse = Boolean(courses.data?.jobs.length);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
        {ready && <ButtonLink href="/dashboard/courses/new">New course</ButtonLink>}
      </div>

      {attention > 0 && (
        <Notice tone="warn" title={attention === 1 ? 'One payment needs your attention' : `${attention} payments need your attention`}
          action={<Link href="/dashboard/invoices?attention=true" className="font-semibold text-link underline underline-offset-4">Review invoices</Link>}>
          The money arrived in your account but did not settle an invoice, for example because the amount was wrong or it came in late. Open the invoice to see why.
        </Notice>
      )}

      {stats.data && courses.data && !(ready && hasCourse) && <Checklist ready={ready} hasCourse={hasCourse} stats={stats.data} />}

      <section aria-labelledby="courses">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="courses" className="text-xl font-bold">Recent courses</h2>
          {hasCourse && <Link href="/dashboard/courses" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">All courses</Link>}
        </div>
        {courses.error && !courses.data ? <LoadError message={courses.error} onRetry={courses.reload} /> : !courses.data ? <Loading label="Loading courses" />
          : hasCourse ? <CourseList courses={courses.data.jobs} />
          : <p className="rounded-card border border-dashed border-control p-6 text-muted">Courses you create show up here.</p>}
      </section>

      <section aria-label="Invoice totals">
        {stats.error && !stats.data ? <LoadError message={stats.error} onRetry={stats.reload} /> : !stats.data ? <Loading label="Loading totals" /> : (
          <dl className="grid gap-6 border-y border-line py-6 sm:grid-cols-[2fr_1fr_1fr]">
            <div>
              <dt className="text-muted">Received through paid invoices</dt>
              <dd className="text-4xl font-bold tracking-tight">{formatUsdc(stats.data.paid_usdc)} <span className="text-lg font-semibold text-muted">USDC</span></dd>
            </div>
            <div><dt className="text-muted">Paid</dt><dd className="text-2xl font-bold">{stats.data.paid_count}</dd></div>
            <div><dt className="text-muted">Awaiting payment</dt><dd className="text-2xl font-bold">{stats.data.pending_count}</dd></div>
          </dl>
        )}
      </section>

      <section aria-labelledby="recent">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="recent" className="text-xl font-bold">Recent invoices</h2>
          {hasInvoice && <Link href="/dashboard/invoices" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">All invoices</Link>}
        </div>
        {recent.error && !recent.data ? <LoadError message={recent.error} onRetry={recent.reload} /> : !recent.data ? <Loading label="Loading invoices" />
          : hasInvoice ? <InvoiceTable invoices={recent.data.invoices} />
          : <p className="rounded-card border border-dashed border-control p-6 text-muted">Invoices you create show up here.</p>}
      </section>
    </div>
  );
}

function Checklist({ ready, hasCourse, stats }: { ready: boolean; hasCourse: boolean; stats: Stats }) {
  const steps = [
    { done: ready, title: 'Set your payout address', body: 'The Stellar account that receives your USDC.', href: '/dashboard/settings', action: 'Set address' },
    { done: hasCourse, title: 'Create your first course', body: 'You get a link to send to your student.', href: '/dashboard/courses/new', action: 'Create course', blocked: !ready },
    { done: stats.has_api_key || stats.has_webhook, title: 'Connect your server', body: 'Optional. Create invoices with an API key and get told by webhook when they’re paid.', href: '/dashboard/developers', action: 'Open developers', optional: true },
  ];
  const next = steps.findIndex((s) => !s.done);
  return (
    <section aria-labelledby="start" className="rounded-card border border-line bg-surface p-5 sm:p-6">
      <h2 id="start" className="text-xl font-bold">Get ready to be paid</h2>
      <ol className="mt-4 divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 last:pb-0">
            <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 font-bold ${s.done ? 'border-ok bg-ok-tint text-ok' : i === next ? 'border-primary text-link' : 'border-line text-muted'}`}>
              {s.done ? <svg viewBox="0 0 16 16" className="size-4"><path d="m3 8.5 3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg> : i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-semibold">{s.title}{s.done && <span className="sr-only"> (done)</span>}</p>
              <p className="text-sm text-muted">{s.body}</p>
            </div>
            {!s.done && !s.blocked && <ButtonLink href={s.href} variant={i === next ? 'primary' : 'secondary'} className="max-sm:w-full">{s.action}</ButtonLink>}
          </li>
        ))}
      </ol>
    </section>
  );
}
