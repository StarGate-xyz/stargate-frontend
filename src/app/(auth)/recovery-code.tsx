'use client';

import { useRouter } from 'next/navigation';
import { SecretOnce } from '@/components/ui';

export function RecoveryCode({ code, replaced }: { code: string; replaced?: boolean }) {
  const router = useRouter();
  return (
    <SecretOnce title={replaced ? 'Your new recovery code' : 'Save your recovery code'} secret={code} confirm="I saved it somewhere safe" onDone={() => router.replace(replaced ? '/dashboard' : '/dashboard/courses/new')}>
      <p>
        {replaced ? 'Your password is changed and the old code no longer works. ' : ''}
        This code is the only way back into your account if you forget your password. We don’t send reset emails, and we can’t show it again.
      </p>
    </SecretOnce>
  );
}
