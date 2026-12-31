'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button, ButtonLink, Notice, SelectField, TextField } from '@/components/ui';
import { amountProblem } from '@/lib/amount';
import { api } from '@/lib/api';
import type { Invoice } from '@/lib/types';
import { useAction } from '@/lib/use-api';
import { useMerchant } from '../../shell';

const EXPIRY = [
  { minutes: 15, label: '15 minutes' }, { minutes: 60, label: '1 hour' }, { minutes: 1440, label: '1 day' },
  { minutes: 10_080, label: '7 days' }, { minutes: 43_200, label: '30 days' },
];

export function NewInvoiceForm() {
  const router = useRouter();
  const { merchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [amountError, setAmountError] = useState<string>();
  // The same details always carry the same key, so a double click or a retry after a dropped connection can't create two invoices.
  const attempt = useRef<{ details: string; key: string }>(undefined);

  if (!merchant.stellar_address) {
    return (
      <div className="max-w-xl">
        <h1 className="mb-6 text-3xl font-bold tracking-tight">New invoice</h1>
        <Notice tone="warn" title="Set your payout address first" action={<ButtonLink href="/dashboard/settings">Set payout address</ButtonLink>}>
          Payments go straight from the payer to your own Stellar account, so we need to know which one.
        </Notice>
      </div>
    );
  }
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold tracking-tight">New invoice</h1>
      <form noValidate className="mt-6 space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (name: string) => String(form.get(name) ?? '').trim();
        const problem = amountProblem(text('amount'));
        setAmountError(problem);
        if (problem) return e.currentTarget.querySelector<HTMLInputElement>('[name=amount]')?.focus();
        const body = {
          amount_usdc: text('amount'), description: text('description') || undefined, reference: text('reference') || undefined,
          expires_in_minutes: Number(text('expires')),
        };
        const details = JSON.stringify(body);
        if (attempt.current?.details !== details) attempt.current = { details, key: crypto.randomUUID() };
        const { key } = attempt.current;
        void run(async () => {
          const { invoice } = await api<{ invoice: Invoice }>('/invoices', { method: 'POST', body, headers: { 'Idempotency-Key': key } });
          router.push(`/dashboard/invoices/${invoice.id}`);
        });
      }}>
        <TextField label="Amount in USDC" name="amount" inputMode="decimal" autoComplete="off" placeholder="25.00" required error={amountError} onChange={() => setAmountError(undefined)} />
        <TextField label="Description" name="description" optional maxLength={500} hint="Shown to the payer." />
        <TextField label="Reference" name="reference" optional maxLength={100} hint="Your own order number. Only you see it." />
        <SelectField label="Expires after" name="expires" defaultValue="1440">
          {EXPIRY.map((o) => <option key={o.minutes} value={o.minutes}>{o.label}</option>)}
        </SelectField>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" busy={busy} className="max-sm:w-full">Create invoice</Button>
      </form>
    </div>
  );
}
