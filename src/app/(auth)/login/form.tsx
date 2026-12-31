'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Notice, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { safeNext, useAction } from '@/lib/use-api';

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Log in</h1>
      <form method="post" className="mt-6 space-y-5" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void run(async () => {
          await api('/auth/login', { method: 'POST', body: { email: String(form.get('email')).trim(), password: form.get('password') } });
          router.replace(safeNext(next));
        });
      }}>
        <TextField label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required maxLength={200} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Log in</Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-x-6 text-link">
        <Link href="/register" className="inline-flex min-h-11 items-center underline underline-offset-4">Create an account</Link>
        <Link href="/reset" className="inline-flex min-h-11 items-center underline underline-offset-4">Forgot your password?</Link>
      </div>
    </>
  );
}
