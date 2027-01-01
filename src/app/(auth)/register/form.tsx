'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, Notice, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-api';
import { RecoveryCode } from '../recovery-code';

export function RegisterForm() {
  const { busy, error, run } = useAction();
  const [recoveryCode, setRecoveryCode] = useState<string>();
  if (recoveryCode) return <RecoveryCode code={recoveryCode} />;
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Create an account</h1>
      <p className="mt-2 text-muted">Free, on testnet. You’ll be able to create an invoice in a few minutes.</p>
      <form method="post" className="mt-6 space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void run(async () => {
          const { recovery_code } = await api<{ recovery_code: string }>('/auth/register', {
            method: 'POST',
            body: { name: String(form.get('name')).trim(), email: String(form.get('email')).trim(), password: form.get('password') },
          });
          setRecoveryCode(recovery_code);
        });
      }}>
        <TextField label="Your name or tutoring school" name="name" autoComplete="organization" required maxLength={100} pattern=".*\S.*" title="Enter a name" hint="Students see this when they pay." />
        <TextField label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <TextField label="Password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint="At least 10 characters." />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-sm text-muted">By creating an account you accept the <Link href="/terms" className="text-link underline underline-offset-4">terms</Link> and <Link href="/privacy" className="text-link underline underline-offset-4">privacy notes</Link>.</p>
      <p className="mt-2">Already have one? <Link href="/login" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">Log in</Link></p>
    </>
  );
}
