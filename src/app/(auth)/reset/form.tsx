'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, Notice, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-api';
import { RecoveryCode } from '../recovery-code';

export function ResetForm() {
  const { busy, error, code, run } = useAction();
  const [recoveryCode, setRecoveryCode] = useState<string>();
  if (recoveryCode) return <RecoveryCode code={recoveryCode} replaced />;
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Reset your password</h1>
      <p className="mt-2 text-muted">Use the recovery code you saved when you signed up. Every other session will be logged out.</p>
      <form method="post" className="mt-6 space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void run(async () => {
          const { recovery_code } = await api<{ recovery_code: string }>('/auth/reset', {
            method: 'POST',
            body: { email: String(form.get('email')).trim(), recovery_code: String(form.get('recovery_code')).trim(), new_password: form.get('new_password') },
          });
          setRecoveryCode(recovery_code);
        });
      }}>
        <TextField label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <TextField label="Recovery code" name="recovery_code" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={100} mono />
        <TextField label="New password" name="new_password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint="At least 10 characters." />
        {(code === 'NETWORK' || code === 'UNAVAILABLE') ? (
          <Notice tone="warn" title="We didn’t get an answer">
            Your password may already be changed. <Link href="/login" className="text-link underline underline-offset-4">Try logging in</Link> with the new one first. If that works, get a new recovery code in Settings, because the old one no longer works.
          </Notice>
        ) : error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Set new password</Button>
      </form>
      <p className="mt-6"><Link href="/login" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">Back to log in</Link></p>
    </>
  );
}
