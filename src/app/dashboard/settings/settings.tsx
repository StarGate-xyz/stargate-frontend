'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, ButtonLink, ExternalLink, Notice, SecretOnce, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { explorerAccount } from '@/lib/format';
import type { Merchant } from '@/lib/types';
import { useAction } from '@/lib/use-api';
import { useMerchant } from '../shell';

export function Settings() {
  return (
    <div className="max-w-2xl space-y-10">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <PayoutAddress />
      <Name />
      <RecoveryCode />
    </div>
  );
}

function PayoutAddress() {
  const { merchant, setMerchant } = useMerchant();
  const { busy, error, code, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [first] = useState(!merchant.stellar_address);
  return (
    <section aria-labelledby="payout" className="space-y-5">
      <div>
        <h2 id="payout" className="text-xl font-bold">Payout address</h2>
        <p className="mt-1 text-muted">The Stellar account that receives your USDC. Payers send straight to it, and only you hold its keys.</p>
      </div>
      {merchant.stellar_address && (
        <p className="break-all rounded-control bg-sunken p-3 font-mono text-sm">
          <ExternalLink href={explorerAccount(merchant.stellar_address)}>{merchant.stellar_address}</ExternalLink>
        </p>
      )}
      {saved && (
        <Notice tone="ok" title="Payout address saved" action={first ? <ButtonLink href="/dashboard/courses/new">Create your first course</ButtonLink> : undefined}>
          New invoices will be paid to this account.{!first && ' Invoices you already created still pay to the old one.'}
        </Notice>
      )}
      <form className="space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const element = e.currentTarget;
        const form = new FormData(element);
        setSaved(false);
        void run(async () => {
          const { merchant: updated } = await api<{ merchant: Merchant }>('/merchants/me/address', {
            method: 'PUT', body: { stellar_address: String(form.get('stellar_address')).trim(), password: form.get('password') },
          });
          setMerchant(updated);
          setSaved(true);
          element.reset();
        });
      }}>
        <TextField label={merchant.stellar_address ? 'New address' : 'Stellar address'} name="stellar_address" mono required maxLength={100} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="G…"
          hint="Starts with G. The account must be active on testnet and have a USDC trustline." />
        <TextField label="Your password" name="password" type="password" autoComplete="current-password" required maxLength={200} hint="We ask again because this decides where your money goes." />
        {error && (
          <Notice tone="bad">
            {error}
            {(code === 'NO_USDC_TRUSTLINE' || code === 'ACCOUNT_NOT_FOUND') && <> <Link href="/docs#testnet-usdc" className="text-link underline underline-offset-4">See how to set it up</Link></>}
          </Notice>
        )}
        <Button type="submit" busy={busy} className="max-sm:w-full">Save address</Button>
      </form>
    </section>
  );
}

function Name() {
  const { merchant, setMerchant } = useMerchant();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <section aria-labelledby="profile" className="space-y-5 border-t border-line pt-8">
      <div>
        <h2 id="profile" className="text-xl font-bold">Your name or tutoring school</h2>
        <p className="mt-1 text-muted">Students see this when they pay. Your login email is <span className="break-all">{merchant.email}</span>.</p>
      </div>
      <form className="space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('name')).trim();
        setSaved(false);
        void run(async () => {
          const { merchant: updated } = await api<{ merchant: Merchant }>('/merchants/me', { method: 'PATCH', body: { name } });
          setMerchant(updated);
          setSaved(true);
        });
      }}>
        <TextField label="Name" name="name" defaultValue={merchant.name} required maxLength={100} pattern=".*\S.*" title="Enter a name" autoComplete="organization" />
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex items-center gap-4">
          <Button type="submit" variant="secondary" busy={busy}>Save name</Button>
          <span role="status" className="font-medium text-ok">{saved && 'Saved'}</span>
        </div>
      </form>
    </section>
  );
}

function RecoveryCode() {
  const { busy, error, run } = useAction();
  const [code, setCode] = useState<string>();
  return (
    <section aria-labelledby="recovery" className="space-y-5 border-t border-line pt-8">
      <div>
        <h2 id="recovery" className="text-xl font-bold">Recovery code</h2>
        <p className="mt-1 text-muted">The only way back into your account if you forget your password. If you lost it, get a new one here. The old code stops working.</p>
      </div>
      {code ? (
        <SecretOnce title="Your new recovery code" secret={code} confirm="I saved it somewhere safe" onDone={() => setCode(undefined)}><p>We can’t show it again.</p></SecretOnce>
      ) : (
        <form className="space-y-5" onSubmit={(e) => {
          e.preventDefault();
          const password = new FormData(e.currentTarget).get('password');
          void run(async () => setCode((await api<{ recovery_code: string }>('/merchants/me/recovery-code', { method: 'POST', body: { password } })).recovery_code));
        }}>
          <TextField label="Your password" name="password" type="password" autoComplete="current-password" required maxLength={200} />
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" variant="secondary" busy={busy}>Get a new code</Button>
        </form>
      )}
    </section>
  );
}
