'use client';

import { useState } from 'react';
import { Button, ConfirmButton, LoadError, Loading, Notice, SecretOnce, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { ApiKey } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';

export function ApiKeys() {
  const { data, error, reload } = useApi<{ api_keys: ApiKey[] }>('/api-keys');
  const create = useAction();
  const [secret, setSecret] = useState<string>();
  return (
    <section aria-labelledby="keys" className="space-y-5">
      <div>
        <h2 id="keys" className="text-xl font-bold">API keys</h2>
        <p className="mt-1 text-muted">A key can create, read and cancel invoices. It can’t change your payout address. Keep it on your server.</p>
      </div>
      {secret ? (
        <SecretOnce title="Your new API key" secret={secret} onDone={() => setSecret(undefined)}><p>Copy it now. We store only a fingerprint, so it can’t be shown again.</p></SecretOnce>
      ) : (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          const element = e.currentTarget;
          const name = String(new FormData(element).get('name')).trim();
          void create.run(async () => {
            const created = await api<{ api_key: ApiKey; secret: string }>('/api-keys', { method: 'POST', body: { name } });
            setSecret(created.secret);
            reload();
          });
        }}>
          <TextField label="Key name" name="name" required maxLength={100} pattern=".*\S.*" title="Enter a name" placeholder="Production server" className="min-w-0 flex-1" autoComplete="off" />
          <Button type="submit" busy={create.busy}>Create key</Button>
        </form>
      )}
      {create.error && <Notice tone="bad">{create.error}</Notice>}
      {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading label="Loading keys" />
        : data.api_keys.length === 0 ? <p className="rounded-card border border-dashed border-control p-5 text-muted">No API keys yet.</p> : (
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {data.api_keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{k.name}</p>
                  <p className="text-sm text-muted"><span className="font-mono">{k.prefix}…</span> · {k.last_used_at ? `last used ${formatDate(k.last_used_at)}` : 'never used'}</p>
                </div>
                <ConfirmButton label="Revoke" title={`Revoke “${k.name}”?`} confirm="Revoke key" body="Anything using this key stops working immediately. This can’t be undone."
                  onConfirm={async () => { await api(`/api-keys/${encodeURIComponent(k.id)}`, { method: 'DELETE' }); reload(); }} />
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
