import type { Job } from './types';

/** Older than this, a read of the ledger no longer proves that the money is there. The API uses the same limit. */
const STALE_MS = 120_000;

/** True when what we know about an open job may be out of date. Finished jobs can't change any more. */
export function doubtful(job: Job, now: number | undefined, offline: boolean): boolean {
  if (job.status === 'settled') return false;
  return offline || now === undefined || job.synced_at === null || now - Date.parse(job.synced_at) > STALE_MS;
}

export const past = (iso: string | null, now: number | undefined): boolean => iso !== null && now !== undefined && Date.parse(iso) <= now;

/**
 * Whether the job shows that a sent step is over: it worked, or something else ended the job first.
 * A change made by the other side alone must not look like the end of ours.
 */
export function finished(action: string, job: Job, before: Job): boolean {
  switch (action) {
    case 'lock': return job.status !== 'waiting' || job.problem !== null;
    case 'deliver': return !['waiting', 'locked'].includes(job.status);
    case 'dispute': return ['disputed', 'settled'].includes(job.status);
    case 'withdraw': return job.freelancer_due !== before.freelancer_due || job.client_due !== before.client_due;
    default: return job.status === 'settled';
  }
}
