/**
 * What this browser tab already sent for an invoice. Written before the
 * transaction leaves the page, so a refresh never invites a second payment.
 */
export type Submission = { hash: string; maxTime: number; state: 'sending' | 'accepted' };

/** Ledger close and Horizon ingestion lag to allow for before calling a transaction lost. */
const SETTLE_SECONDS = 60;

const key = (invoiceId: string) => `stargate:submission:${invoiceId}`;

export function loadSubmission(invoiceId: string): Submission | undefined {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(invoiceId)) ?? 'null') as Partial<Submission> | null;
    if (v && /^[0-9a-f]{64}$/.test(v.hash ?? '') && typeof v.maxTime === 'number') {
      return { hash: v.hash!, maxTime: v.maxTime, state: v.state === 'accepted' ? 'accepted' : 'sending' };
    }
  } catch { /* storage blocked or damaged: treat as nothing sent */ }
  return undefined;
}

export function saveSubmission(invoiceId: string, submission: Submission): void {
  try { sessionStorage.setItem(key(invoiceId), JSON.stringify(submission)); } catch { /* the in-memory copy still guards this page */ }
}

export function clearSubmission(invoiceId: string): void {
  try { sessionStorage.removeItem(key(invoiceId)); } catch { /* nothing stored */ }
}

/** Once its time bound is safely past, a transaction the ledger has never seen can no longer land. */
export const canNoLongerLand = (maxTime: number, nowMs: number): boolean => nowMs / 1000 > maxTime + SETTLE_SECONDS;
