'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink, Notice, SelectField, TextField } from '@/components/ui';
import { amountProblem } from '@/lib/amount';
import { api } from '@/lib/api';
import { openPractice } from '@/lib/practice';
import type { Job, Merchant } from '@/lib/types';
import { WalletError } from '@/lib/wallets';
import { useAction } from '@/lib/use-api';
import { useMerchant } from '../../shell';

export default function NewCoursePage() {
  const router = useRouter();
  const { merchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [problems, setProblems] = useState<{ title?: string; amount?: string }>({});
  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">New course</h1>
      {!merchant.stellar_address ? (
        <FirstAddress />
      ) : (
        <form noValidate className="space-y-5" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const text = (name: string) => String(form.get(name) ?? '').trim();
          const found = { title: text('title') ? undefined : 'Say what you will teach.', amount: amountProblem(text('amount')) };
          setProblems(found);
          if (found.title || found.amount) return e.currentTarget.querySelector<HTMLInputElement>(found.title ? '[name=title]' : '[name=amount]')?.focus();
          void run(async () => {
            const { job } = await api<{ job: Job }>('/jobs', { method: 'POST', body: { title: text('title'), amount_usdc: text('amount'), deliver_in_days: Number(text('days')) } });
            router.push(`/dashboard/courses/${job.id}`);
          });
        }}>
          <TextField label="What will you teach?" name="title" maxLength={120} placeholder="IGCSE maths, 8 lessons" required error={problems.title} onChange={() => setProblems((p) => ({ ...p, title: undefined }))} />
          <TextField label="Price in dollars" name="amount" inputMode="decimal" autoComplete="off" placeholder="200" required hint="Paid in USDC. Your student locks all of it before you teach. For a long course, create one link per month." error={problems.amount} onChange={() => setProblems((p) => ({ ...p, amount: undefined }))} />
          <SelectField label="When will the last lesson be done?" name="days" defaultValue="30" hint="Counted from when the money is locked. After that, your student can take it back.">
            {[7, 14, 30, 45, 60].map((d) => <option key={d} value={d}>Within {d} days</option>)}
          </SelectField>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" busy={busy} className="max-sm:w-full">Create link</Button>
        </form>
      )}
    </div>
  );
}

/** Where the money goes has to be known before the first course. */
function FirstAddress() {
  const { setMerchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [failed, setFailed] = useState<string>();
  return (
    <div className="space-y-5">
      <form className="space-y-4 rounded-card border border-line bg-surface p-5" onSubmit={(e) => {
        e.preventDefault();
        const password = new FormData(e.currentTarget).get('password');
        setFailed(undefined);
        void run(async () => {
          let address: string;
          try { address = await openPractice('freelancer', 'Test SDF Network ; September 2015'); } catch (err) {
            return setFailed(err instanceof WalletError ? err.message : 'That didn’t work. Try again.');
          }
          const { merchant } = await api<{ merchant: Merchant }>('/merchants/me/address', { method: 'PUT', body: { stellar_address: address, password } });
          setMerchant(merchant);
        });
      }}>
        <h2 className="text-xl font-bold">Just trying it? Use a practice wallet</h2>
        <p className="text-muted">We make one in this browser, on Stellar’s test network. The money in it is free and has no value.</p>
        <TextField label="Your password" name="password" type="password" autoComplete="current-password" required maxLength={200} hint="We ask again because this decides where your money goes." />
        {(failed ?? error) && <Notice tone="bad">{failed ?? error}</Notice>}
        <Button type="submit" busy={busy} className="max-sm:w-full">Make a practice wallet</Button>
      </form>
      <Notice title="Have a wallet already?" action={<ButtonLink variant="secondary" href="/dashboard/settings">Set payout address</ButtonLink>}>Use your own Stellar address. It is fixed when you create a course, so your student can see where the money will go.</Notice>
    </div>
  );
}
