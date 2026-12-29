/** What became of a transaction handed to Horizon. `unknown` means it may still land, so it is never safe to pay again. */
export type SubmitResult =
  | { kind: 'accepted' }
  | { kind: 'unknown' }
  | { kind: 'failed'; codes: string[] };

export type LookupResult = 'applied' | 'failed' | 'absent' | 'unreachable';

const base = (url: string) => url.replace(/\/+$/, '');

export async function submitTransaction(horizonUrl: string, signedXdr: string, hash: string, settleMs = 6_000): Promise<SubmitResult> {
  let res: Response;
  try {
    res = await fetch(`${base(horizonUrl)}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ tx: signedXdr }).toString(),
      signal: AbortSignal.timeout(65_000),
    });
  } catch {
    return { kind: 'unknown' };
  }
  const json: unknown = await res.json().catch(() => undefined);
  if (res.ok) return (json as { successful?: boolean } | undefined)?.successful === false ? { kind: 'failed', codes: ['tx_failed'] } : { kind: 'accepted' };
  if (res.status !== 400) return { kind: 'unknown' };
  const codes = resultCodes(json);
  if (codes.includes('tx_bad_seq')) {
    // The sequence number was used: by this very transaction, or by another one that rules it out for good.
    await new Promise((done) => setTimeout(done, settleMs));
    const found = await lookupTransaction(horizonUrl, hash);
    if (found === 'applied') return { kind: 'accepted' };
    // Not there may only mean not there yet.
    if (found !== 'failed') return { kind: 'unknown' };
  }
  return { kind: 'failed', codes };
}

function resultCodes(json: unknown): string[] {
  const codes = (json as { extras?: { result_codes?: { transaction?: unknown; operations?: unknown } } } | undefined)?.extras?.result_codes;
  const operations = Array.isArray(codes?.operations) ? codes.operations : [];
  return [codes?.transaction, ...operations].filter((c): c is string => typeof c === 'string' && c !== 'op_success');
}

/** Close time of the newest ledger Horizon has read, or undefined if it can't say. */
export async function ledgerTime(horizonUrl: string): Promise<number | undefined> {
  try {
    const res = await fetch(`${base(horizonUrl)}/ledgers?order=desc&limit=1`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { _embedded?: { records?: { closed_at?: string }[] } };
    const time = Date.parse(json._embedded?.records?.[0]?.closed_at ?? '');
    return Number.isNaN(time) ? undefined : time;
  } catch {
    return undefined;
  }
}

export async function lookupTransaction(horizonUrl: string, hash: string): Promise<LookupResult> {
  try {
    const res = await fetch(`${base(horizonUrl)}/transactions/${hash}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) return 'absent';
    if (!res.ok) return 'unreachable';
    const json = (await res.json()) as { successful?: boolean };
    return json.successful === false ? 'failed' : 'applied';
  } catch {
    return 'unreachable';
  }
}
