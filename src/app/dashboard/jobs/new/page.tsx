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

export default function NewJobPage() {
  const router = useRouter();
  const { merchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [problems, setProblems] = useState<{ title?: string; amount?: string }>({});
  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">New job</h1>
      {!merchant.stellar_address ? (
        <FirstAddress />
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

/** Where the money goes has to be known before the first job. */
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
      <Notice title="Have a wallet already?" action={<ButtonLink variant="secondary" href="/dashboard/settings">Set payout address</ButtonLink>}>Use your own Stellar address. It is fixed when you create a job, so your client can see where the money will go.</Notice>
    </div>
  );
}
