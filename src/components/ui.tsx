'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react';
import type { InvoiceStatus } from '@/lib/types';

const cx = (...c: unknown[]) => c.filter(Boolean).join(' ');

const BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';
const VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-strong',
  secondary: 'border border-control bg-surface text-ink hover:bg-sunken',
  danger: 'border border-bad bg-surface text-bad hover:bg-bad-tint',
  quiet: 'text-link hover:bg-tint',
};
type Variant = keyof typeof VARIANTS;

export function Button({ variant = 'primary', busy, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={busy || rest.disabled} aria-busy={busy || undefined} className={cx(BUTTON, VARIANTS[variant], className)}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = 'primary', className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...rest} className={cx(BUTTON, VARIANTS[variant], className)} />;
}

export function Spinner() {
  return <span aria-hidden="true" className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}

export function ExternalLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx('text-link underline underline-offset-4', className)}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

type FieldProps = { label: string; hint?: ReactNode; error?: string; className?: string; optional?: boolean };
const CONTROL = 'block min-h-11 w-full rounded-control border bg-surface px-3 py-2 text-ink';

function useField({ hint, error }: Pick<FieldProps, 'hint' | 'error'>) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return { id, control: { id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined } as const };
}

function FieldShell({ id, label, hint, error, className, optional, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-medium text-bad">{error}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className, optional, mono, ...input }: FieldProps & { mono?: boolean } & Omit<ComponentProps<'input'>, 'id'>) {
  const { id, control } = useField({ hint, error });
  return (
    <FieldShell {...{ id, label, hint, error, className, optional }}>
      <input {...input} {...control} className={cx(CONTROL, error ? 'border-bad' : 'border-control', mono && 'font-mono text-sm')} />
    </FieldShell>
  );
}

export function SelectField({ label, hint, error, className, optional, children, ...select }: FieldProps & Omit<ComponentProps<'select'>, 'id'>) {
  const { id, control } = useField({ hint, error });
  return (
    <FieldShell {...{ id, label, hint, error, className, optional }}>
      <select {...select} {...control} className={cx(CONTROL, error ? 'border-bad' : 'border-control')}>{children}</select>
    </FieldShell>
  );
}

const TONES = {
  bad: 'border-bad bg-bad-tint',
  warn: 'border-warn bg-warn-tint',
  ok: 'border-ok bg-ok-tint',
  info: 'border-line bg-sunken',
};

export function Notice({ tone = 'info', title, children, action }: { tone?: keyof typeof TONES; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : undefined} className={cx('rounded-card border p-4 text-ink', TONES[tone])}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cx('text-sm', title && 'mt-1')}>{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <Notice tone="bad" title="This didn’t load" action={<Button variant="secondary" onClick={onRetry}>Try again</Button>}>{message}</Notice>;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <p role="status" className="flex items-center gap-3 py-8 text-muted"><Spinner />{label}…</p>;
}

const STATUS: Record<InvoiceStatus, { label: string; className: string }> = {
  pending: { label: 'Awaiting payment', className: 'bg-warn-tint text-warn' },
  paid: { label: 'Paid', className: 'bg-ok-tint text-ok' },
  expired: { label: 'Expired', className: 'bg-sunken text-muted' },
  cancelled: { label: 'Cancelled', className: 'bg-sunken text-muted' },
};
export const statusLabel = (s: InvoiceStatus) => STATUS[s]?.label ?? s;
export function StatusBadge({ status, cancelling }: { status: InvoiceStatus; cancelling?: boolean }) {
  if (status === 'pending' && cancelling) return <Tag className="bg-warn-tint text-warn">Cancelling</Tag>;
  return <Tag className={STATUS[status]?.className}>{statusLabel(status)}</Tag>;
}
export function Tag({ children, className = 'bg-sunken text-muted' }: { children: ReactNode; className?: string }) {
  return <span className={cx('inline-block whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold', className)}>{children}</span>;
}
export function TestnetTag() {
  return <Tag className="border border-warn text-warn">Testnet</Tag>;
}

export function CopyButton({ value, label = 'Copy', variant = 'secondary', className }: { value: string; label?: string; variant?: Variant; className?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Button variant={variant} className={className} onClick={() => {
      // Undefined on pages that are not served securely.
      (navigator.clipboard?.writeText(value) ?? Promise.reject(new Error('no clipboard'))).then(() => setState('copied'), () => setState('failed'));
    }}>
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select and copy by hand' : label}</span>
    </Button>
  );
}

/** A value to copy, shown in full. */
export function CopyValue({ label, value, copy = `Copy ${label.toLowerCase()}`, note }: { label: string; value: string; copy?: string; note?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="break-all font-mono text-sm">{value}</p>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      <CopyButton value={value} label={copy} className="shrink-0 text-sm" />
    </div>
  );
}

export function Dialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-6 text-ink">
      <h2 id={id} className="text-xl font-bold">{title}</h2>
      {open && <div className="mt-3">{children}</div>}
    </dialog>
  );
}

/** Asks before something that can't be undone. */
export function ConfirmButton({ label, title, body, confirm, onConfirm, variant = 'danger', className, disabled }: {
  label: string; title: string; body: ReactNode; confirm: string; onConfirm: () => Promise<void>; variant?: Variant; className?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <>
      <Button variant={variant} className={className} disabled={disabled} onClick={() => { setError(undefined); setOpen(true); }}>{label}</Button>
      <Dialog open={open} title={title} onClose={() => setOpen(false)}>
        <div className="text-muted">{body}</div>
        {error && <div className="mt-4"><Notice tone="bad">{error}</Notice></div>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setOpen(false)}>Keep it</Button>
          <Button variant="danger" busy={busy} onClick={async () => {
            setBusy(true);
            setError(undefined);
            try { await onConfirm(); setOpen(false); } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong. Try again.'); } finally { setBusy(false); }
          }}>{confirm}</Button>
        </div>
      </Dialog>
    </>
  );
}

/** A secret the API returns only once. It stays on screen until the user says they stored it. */
export function SecretOnce({ title, secret, children, confirm = 'I saved it', onDone }: { title: string; secret: string; children: ReactNode; confirm?: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (saved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // Links inside the app don't unload the page, so they need their own question.
    const ask = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || link.getAttribute('target') === '_blank' || e.metaKey || e.ctrlKey) return;
      if (window.confirm('Leave without saving this? It can’t be shown again.')) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('click', ask, true);
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('click', ask, true); };
  }, [saved]);
  return (
    <section aria-labelledby={id} className="rounded-card border border-line bg-surface p-6">
      <h2 id={id} ref={heading} tabIndex={-1} className="text-xl font-bold outline-none">{title}</h2>
      <div className="mt-2 text-muted">{children}</div>
      <p data-testid="secret" className="mt-4 select-all break-all rounded-control bg-sunken p-4 font-mono font-medium">{secret}</p>
      <CopyButton value={secret} className="mt-3 w-full" />
      <label className="mt-5 flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-primary" />
        {confirm}
      </label>
      <Button className="mt-3 w-full" disabled={!saved} onClick={onDone}>Continue</Button>
    </section>
  );
}
