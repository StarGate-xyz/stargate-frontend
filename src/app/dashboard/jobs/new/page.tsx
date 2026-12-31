'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink, Notice, SelectField, TextField } from '@/components/ui';
import { amountProblem } from '@/lib/amount';
import { api } from '@/lib/api';
import type { Job } from '@/lib/types';
import { useAction } from '@/lib/use-api';
import { useMerchant } from '../../shell';

export default function NewJobPage() {
  const router = useRouter();
  const { merchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [problems, setProblems] = useState<{ title?: string; amount?: string }>({});
  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">New job</h1>
      {!merchant.stellar_address ? (
        <Notice tone="warn" title="Set your payout address first" action={<ButtonLink href="/dashboard/settings">Set payout address</ButtonLink>}>It is fixed when you create a job, so your client can see where the money will go.</Notice>
      ) : (
        <form noValidate className="space-y-5" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const text = (name: string) => String(form.get(name) ?? '').trim();
          const found = { title: text('title') ? undefined : 'Say what you will deliver.', amount: amountProblem(text('amount')) };
          setProblems(found);
          if (found.title || found.amount) return e.currentTarget.querySelector<HTMLInputElement>(found.title ? '[name=title]' : '[name=amount]')?.focus();
          void run(async () => {
            const { job } = await api<{ job: Job }>('/jobs', { method: 'POST', body: { title: text('title'), amount_usdc: text('amount'), deliver_in_days: Number(text('days')) } });
            router.push(`/dashboard/jobs/${job.id}`);
          });
        }}>
          <TextField label="What will you deliver?" name="title" maxLength={120} placeholder="Logo and brand guide" required error={problems.title} onChange={() => setProblems((p) => ({ ...p, title: undefined }))} />
          <TextField label="Price in dollars" name="amount" inputMode="decimal" autoComplete="off" placeholder="800" required hint="Paid in USDC. Your client locks all of it before you start." error={problems.amount} onChange={() => setProblems((p) => ({ ...p, amount: undefined }))} />
          <SelectField label="How long do you need?" name="days" defaultValue="14" hint="Counted from when the money is locked. After that, your client can take it back.">
            {[3, 7, 14, 30, 60].map((d) => <option key={d} value={d}>{d} days</option>)}
          </SelectField>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" busy={busy} className="max-sm:w-full">Create link</Button>
        </form>
      )}
    </div>
  );
}
