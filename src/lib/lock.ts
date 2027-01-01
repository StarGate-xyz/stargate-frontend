import { toStroops } from './amount';
import type { Job, JobAction } from './types';
import { fromBase64, Reader, UnexpectedTransaction } from './xdr';

/**
 * Checks a job's transaction before a wallet sees it: exactly one call, to this job's
 * contract, with this job's terms. The expected bytes are built here and compared, so
 * nothing in between has to be understood. Written by hand to keep the Stellar SDK out
 * of the page.
 */
export type PreparedStep = { maxTime: number; body: Uint8Array<ArrayBuffer> };

type Terms = Pick<Job, 'id' | 'freelancer' | 'referee' | 'amount_usdc' | 'deliver_days' | 'review_secs'>;

/**
 * The only contract this page will have anyone sign for. Fixed here, not taken from the API, so a
 * hacked API can't point people at a contract of its own. Its token is fixed too, and it calls
 * nothing else, so any extra approval hidden in a transaction can't be used by anyone.
 */
export const LOCK_CONTRACT = process.env.NEXT_PUBLIC_LOCK_CONTRACT_ID || 'CCO2IEA63JKH5RN6FUWK7VOEHJSEEEAVASA7DU2D66X2DYMMIAA3CG32';
/** The most one step may cost in network fees: 1 XLM. */
const MAX_FEE_STROOPS = 10_000_000;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const join = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const u64 = (n: bigint) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, n); return b; };
/** Length, bytes, and zeros up to a multiple of four. */
const opaque = (b: Uint8Array) => join(u32(b.length), b, new Uint8Array((4 - (b.length % 4)) % 4));
const text = (s: string) => opaque(new TextEncoder().encode(s));

/** The 32 bytes inside a G… or C… address. The wallet and the network check the checksum. */
function addressBytes(address: string): Uint8Array {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const c of address) {
    const v = BASE32.indexOf(c);
    if (v < 0) throw new UnexpectedTransaction('An address could not be read.');
    buffer = ((buffer << 5) | v) & 0xfff;
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((buffer >> bits) & 0xff); }
  }
  if (out.length !== 35) throw new UnexpectedTransaction('An address could not be read.');
  return Uint8Array.from(out.slice(1, 33));
}
const contractAddress = (c: string) => join(u32(1), addressBytes(c));

// Contract values: a type number, then the value.
const accountValue = (g: string) => join(u32(18), u32(0), u32(0), addressBytes(g));
const u64Value = (n: number) => join(u32(5), u64(BigInt(n)));
const i128Value = (n: bigint) => join(u32(10), u64(n >> 64n), u64(n & 0xffff_ffff_ffff_ffffn));
const bytesValue = (b: Uint8Array) => join(u32(13), opaque(b));
const field = (name: string, value: Uint8Array) => join(u32(15), text(name), value);
const uuidBytes = (id: string) => Uint8Array.from(id.replaceAll('-', '').match(/../g) ?? [], (h) => parseInt(h, 16));

const termsValue = (t: Terms) => join(
  u32(17), u32(1), u32(6),
  field('amount', i128Value(toStroops(t.amount_usdc))),
  field('delivery_secs', u64Value(t.deliver_days * 86_400)),
  field('freelancer', accountValue(t.freelancer)),
  field('id', bytesValue(uuidBytes(t.id))),
  field('referee', accountValue(t.referee)),
  field('review_secs', u64Value(t.review_secs)),
);

/** Where the contract keeps a lock with these terms: their hash. */
export const lockKey = async (t: Terms): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', termsValue(t)));

export async function checkStep(xdr: string, action: JobAction, signer: string, job: Terms & Pick<Job, 'contract_id'>): Promise<PreparedStep> {
  if (job.contract_id !== LOCK_CONTRACT) throw new UnexpectedTransaction('This course uses a contract we don’t know.');
  const args = action === 'lock' ? [accountValue(signer), termsValue(job)] : [bytesValue(await lockKey(job))];
  const expected = join(u32(0), contractAddress(job.contract_id), text(action), u32(args.length), ...args);
  try {
    const bytes = fromBase64(xdr);
    const r = new Reader(bytes);
    r.expect(2, 'envelope type');
    if (r.account() !== signer) throw new UnexpectedTransaction('Unexpected signer.');
    if (r.u32() > MAX_FEE_STROOPS) throw new UnexpectedTransaction('Unexpected fee.');
    r.i64(); // sequence number
    r.expect(1, 'preconditions');
    r.i64(); // earliest time
    const maxTime = Number(r.i64());
    r.expect(0, 'memo');
    r.expect(1, 'number of operations');
    r.expect(0, 'operation source');
    r.expect(24, 'operation type');
    if (!r.take(expected.length).every((b, i) => b === expected[i])) throw new UnexpectedTransaction('The transaction does not match this job.');
    // What follows is the signer's own approval of that call and its resource limits. No signatures yet.
    const end = bytes.length - 4;
    if (maxTime <= 0 || end <= r.offset || bytes.slice(end).some(Boolean)) throw new UnexpectedTransaction('Unexpected transaction.');
    return { maxTime, body: bytes.slice(4, end) };
  } catch (err) {
    if (err instanceof UnexpectedTransaction) throw err;
    throw new UnexpectedTransaction('The transaction could not be read.');
  }
}
