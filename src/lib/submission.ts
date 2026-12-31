/**
 * What this browser already sent for an invoice. Written before the transaction
 * leaves the page and shared between tabs, so neither a refresh nor opening the
 * link again invites a second payment.
 */
export type Submission = { hash: string; maxTime: number; state: 'sending' | 'accepted' };

/** Horizon answers from several servers, which can be a few ledgers apart. */
const SETTLE_SECONDS = 60;
const FORGET_SECONDS = 7 * 24 * 3600;

const PREFIX = 'stargate:submission:';
const key = (invoiceId: string) => PREFIX + invoiceId;

export function loadSubmission(invoiceId: string): Submission | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(key(invoiceId)) ?? 'null') as Partial<Submission> | null;
    if (v && /^[0-9a-f]{64}$/.test(v.hash ?? '') && typeof v.maxTime === 'number') {
      return { hash: v.hash!, maxTime: v.maxTime, state: v.state === 'accepted' ? 'accepted' : 'sending' };
    }
  } catch { /* storage blocked or damaged: treat as nothing sent */ }
  return undefined;
}

export function saveSubmission(invoiceId: string, submission: Submission): void {
  try { localStorage.setItem(key(invoiceId), JSON.stringify(submission)); forgetOld(); } catch { /* the in-memory copy still guards this page */ }
}

export function clearSubmission(invoiceId: string): void {
  try { localStorage.removeItem(key(invoiceId)); } catch { /* nothing stored */ }
}

function forgetOld(): void {
  for (const name of Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))) {
    const old = loadSubmission(name.slice(PREFIX.length));
    if (!old || old.maxTime < Date.now() / 1000 - FORGET_SECONDS) localStorage.removeItem(name);
  }
}

/** Calls back when another tab sends a payment for this invoice. */
export function onSubmittedElsewhere(invoiceId: string, notify: (s: Submission) => void): () => void {
  const listen = (e: StorageEvent) => {
    if (e.key !== key(invoiceId)) return;
    const submission = loadSubmission(invoiceId);
    if (submission) notify(submission);
  };
  window.addEventListener('storage', listen);
  return () => window.removeEventListener('storage', listen);
}

/**
 * Whether a transaction the ledger doesn't show is gone for good. `ledgerMs` is the close
 * time of the newest ledger Horizon has read. The payer's clock proves nothing: Horizon
 * may simply be behind.
 */
export const canNoLongerLand = (maxTime: number, ledgerMs: number): boolean => ledgerMs / 1000 > maxTime + SETTLE_SECONDS;
