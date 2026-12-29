'use client';

import { useState } from 'react';
import { Button, ConfirmButton, LoadError, Loading, Notice, SecretOnce, Tag, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, shorten } from '@/lib/format';
import { WEBHOOK_EVENTS, type Delivery, type Webhook } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';

const EVENT_TEXT = { 'invoice.paid': 'Invoice paid', 'invoice.expired': 'Invoice expired', 'invoice.cancelled': 'Invoice cancelled' };

export function Webhooks() {
  const { data, error, reload } = useApi<{ webhooks: Webhook[] }>('/webhooks');
  const create = useAction();
  const [secret, setSecret] = useState<{ value: string; url: string; rotated: boolean }>();
  return (
    <section aria-labelledby="webhooks" className="space-y-5">
      <div>
        <h2 id="webhooks" className="text-xl font-bold">Webhooks</h2>
        <p className="mt-1 text-muted">We send a signed request to your server when an invoice changes. Check the signature before you trust it.</p>
      </div>
      {secret ? (
        <SecretOnce key={secret.value} title={secret.rotated ? 'Your new signing secret' : 'Your signing secret'} secret={secret.value} onDone={() => setSecret(undefined)}>
          <p className="break-all">For <span className="font-mono text-sm text-ink">{secret.url}</span></p>
          <p className="mt-2">Your server needs this to check signatures. It can’t be shown again.{secret.rotated && ' The old secret keeps working for 24 hours, so you have time to switch.'}</p>
        </SecretOnce>
      ) : (
        <form className="space-y-4 rounded-card border border-line bg-surface p-5" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void create.run(async () => {
            const created = await api<{ webhook: Webhook; secret: string }>('/webhooks', { method: 'POST', body: { url: String(form.get('url')).trim(), events: form.getAll('events') } });
            setSecret({ value: created.secret, url: created.webhook.url, rotated: false });
            reload();
          });
        }}>
          <TextField label="Endpoint URL" name="url" type="url" required pattern="https://.+" title="Start with https://" placeholder="https://example.com/webhooks/stargate" hint="Must be public and use https." autoComplete="off" />
          <fieldset>
            <legend className="font-semibold">Events</legend>
            <div className="mt-1 flex flex-wrap gap-x-6">
              {WEBHOOK_EVENTS.map((event) => (
                <label key={event} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" name="events" value={event} defaultChecked className="size-5 accent-primary" />{EVENT_TEXT[event]}
                </label>
              ))}
            </div>
          </fieldset>
          {create.error && <Notice tone="bad">{create.error}</Notice>}
          <Button type="submit" busy={create.busy}>Add endpoint</Button>
        </form>
      )}
      {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading label="Loading endpoints" />
        : data.webhooks.length === 0 ? <p className="rounded-card border border-dashed border-control p-5 text-muted">No endpoints yet.</p>
        : <ul className="space-y-4">{data.webhooks.map((w) => <Endpoint key={w.id} webhook={w} locked={Boolean(secret)} onSecret={(value) => setSecret({ value, url: w.url, rotated: true })} onChange={reload} />)}</ul>}
    </section>
  );
}

/** `locked`: another secret is on screen and not saved yet. */
function Endpoint({ webhook, locked, onSecret, onChange }: { webhook: Webhook; locked: boolean; onSecret: (secret: string) => void; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const test = useAction();
  const path = `/webhooks/${encodeURIComponent(webhook.id)}`;
  return (
    <li className="rounded-card border border-line bg-surface p-5">
      <p className="break-all font-mono text-sm font-medium">{webhook.url}</p>
      <p className="mt-1 text-sm text-muted">{webhook.events.map((e) => EVENT_TEXT[e] ?? e).join(', ')}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" busy={test.busy} onClick={() => void test.run(async () => {
          await api(`${path}/test`, { method: 'POST' });
          setOpen(true);
          setVersion((v) => v + 1);
        })}>Send test</Button>
        <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide deliveries' : 'Show deliveries'}</Button>
        <ConfirmButton variant="secondary" disabled={locked} label="Rotate secret" title="Rotate the signing secret?" confirm="Rotate secret"
          body="You get a new secret. The old one keeps signing too for 24 hours, so you can switch without missing events."
          onConfirm={async () => onSecret((await api<{ secret: string }>(`${path}/rotate-secret`, { method: 'POST' })).secret)} />
        <ConfirmButton label="Delete" title="Delete this endpoint?" confirm="Delete endpoint" body="It stops receiving events immediately."
          onConfirm={async () => { await api(path, { method: 'DELETE' }); onChange(); }} />
      </div>
      {test.error && <div className="mt-4"><Notice tone="bad">{test.error}</Notice></div>}
      {open && <Deliveries key={version} path={path} />}
    </li>
  );
}

const DELIVERY = {
  delivered: { label: 'Delivered', className: 'bg-ok-tint text-ok' },
  pending: { label: 'Queued', className: 'bg-warn-tint text-warn' },
  dead: { label: 'Failed', className: 'bg-bad-tint text-bad' },
};

function Deliveries({ path }: { path: string }) {
  const { data, error, reload } = useApi<{ deliveries: Delivery[] }>(`${path}/deliveries`);
  const retry = useAction();
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-bold">Latest deliveries</h3>
        <Button variant="quiet" onClick={reload}>Refresh</Button>
      </div>
      {retry.error && <Notice tone="bad">{retry.error}</Notice>}
      {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <Loading label="Loading deliveries" />
        : data.deliveries.length === 0 ? <p className="py-2 text-muted">Nothing sent yet. Send a test to try your endpoint.</p> : (
          <ul className="divide-y divide-line">
            {data.deliveries.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><Tag className={DELIVERY[d.status]?.className}>{DELIVERY[d.status]?.label ?? d.status}</Tag><span className="font-mono">{d.event_type}</span></p>
                  <p className="mt-1 text-muted">
                    {formatDate(d.created_at)}{d.invoice_id && `, invoice ${shorten(d.invoice_id, 8, 0)}`}. {d.attempts} {d.attempts === 1 ? 'attempt' : 'attempts'}{d.response_code && `, last response ${d.response_code}`}
                    {d.status === 'pending' && d.attempts > 0 && d.next_attempt_at && `, next try ${formatDate(d.next_attempt_at)}`}
                  </p>
                  {d.last_error && d.status !== 'delivered' && <p className="mt-1 break-words text-bad">{d.last_error}</p>}
                </div>
                {d.status === 'dead' && <Button variant="secondary" busy={retry.busy} onClick={() => void retry.run(async () => { await api(`/webhooks/deliveries/${encodeURIComponent(d.id)}/retry`, { method: 'POST' }); reload(); })}>Retry</Button>}
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
