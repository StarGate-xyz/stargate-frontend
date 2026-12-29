'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink, LoadError, Loading, Notice, SelectField, statusLabel, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import type { Invoice, InvoiceStatus } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';
import { InvoiceTable } from '../invoice-table';

type Page = { invoices: Invoice[]; next_cursor: string | null };
const STATUSES: InvoiceStatus[] = ['pending', 'paid', 'expired', 'cancelled'];

export function InvoiceList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = STATUSES.find((s) => s === params.get('status')) ?? '';
  const q = (params.get('q') ?? '').slice(0, 100);
  const attention = params.get('attention') === 'true';
  const filtered = Boolean(status || q || attention);

  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (q) query.set('q', q);
  if (attention) query.set('attention', 'true');
  const base = `/invoices?${query}`;

  const show = (next: { status: string; q: string }) => {
    const url = new URLSearchParams();
    if (next.status) url.set('status', next.status);
    if (next.q) url.set('q', next.q);
    if (attention) url.set('attention', 'true');
    router.push(url.size ? `${pathname}?${url}` : pathname);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Invoices</h1>
        <ButtonLink href="/dashboard/invoices/new">New invoice</ButtonLink>
      </div>
      <form key={`filters ${base}`} role="search" className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
        e.preventDefault();
        show({ status, q: String(new FormData(e.currentTarget).get('q')).trim() });
      }}>
        <SelectField label="Status" name="status" className="max-sm:w-full sm:w-48" defaultValue={status} onChange={(e) => show({ status: e.target.value, q })}>
          <option value="">All</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </SelectField>
        <TextField label="Search" name="q" type="search" defaultValue={q} maxLength={100} placeholder="Reference, description or ID" className="min-w-0 flex-1 sm:max-w-sm" />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      {attention && (
        <p className="text-muted">
          Showing invoices with a payment that didn’t settle them. <Link href="/dashboard/invoices" className="text-link underline underline-offset-4">Show all invoices</Link>
        </p>
      )}
      <Results key={base} base={base} filtered={filtered} />
    </div>
  );
}

function Results({ base, filtered }: { base: string; filtered: boolean }) {
  const { data, error, reload } = useApi<Page>(base);
  const [more, setMore] = useState<Page>();
  const action = useAction();
  if (error && !data) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading invoices" />;
  const invoices = [...data.invoices, ...(more?.invoices ?? [])];
  const cursor = more ? more.next_cursor : data.next_cursor;
  if (!invoices.length) {
    return filtered
      ? <Notice title="No invoices match">Try a different status or search. <Link href="/dashboard/invoices" className="text-link underline underline-offset-4">Clear filters</Link></Notice>
      : <Notice title="No invoices yet" action={<ButtonLink href="/dashboard/invoices/new" variant="secondary">Create your first invoice</ButtonLink>}>An invoice gives you a payment link to share.</Notice>;
  }
  return (
    <div className="space-y-4">
      <InvoiceTable invoices={invoices} />
      {action.error && <Notice tone="bad">{action.error}</Notice>}
      {cursor && (
        <Button variant="secondary" busy={action.busy} className="w-full sm:w-auto" onClick={() => void action.run(async () => {
          const page = await api<Page>(`${base}${base.endsWith('?') ? '' : '&'}cursor=${encodeURIComponent(cursor)}`);
          setMore((m) => ({ invoices: [...(m?.invoices ?? []), ...page.invoices], next_cursor: page.next_cursor }));
        })}>Load more</Button>
      )}
    </div>
  );
}
