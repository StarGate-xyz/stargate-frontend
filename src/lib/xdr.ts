import { toStroops } from './amount';
import type { Checkout } from './types';

/**
 * A reader for the one transaction shape Stargate prepares: a single USDC payment.
 * It lets the page check what it is about to hand to a wallet, and compute the
 * transaction hash before submitting, so a lost connection can be resolved from
 * the ledger. Anything outside that shape is refused. Reading it by hand keeps
 * the Stellar SDK out of the checkout bundle.
 */
export type PreparedPayment = {
  source: string; destination: string; assetCode: string; assetIssuer: string; amount: bigint;
  /** Unix seconds after which the network refuses the transaction. */
  maxTime: number;
  /** The transaction without its signatures. */
  body: Uint8Array<ArrayBuffer>;
};

export class UnexpectedTransaction extends Error {
  constructor(message: string) { super(message); this.name = 'UnexpectedTransaction'; }
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ACCOUNT = 6 << 3;
const MUXED = 12 << 3;

function strkey(version: number, payload: Uint8Array): string {
  const data = new Uint8Array(payload.length + 3);
  data[0] = version;
  data.set(payload, 1);
  let crc = 0;
  for (const byte of data.subarray(0, payload.length + 1)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  data[payload.length + 1] = crc & 0xff;
  data[payload.length + 2] = crc >> 8;
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const byte of data) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(buffer >> bits) & 31];
      buffer &= (1 << bits) - 1;
    }
  }
  return bits ? out + BASE32[(buffer << (5 - bits)) & 31] : out;
}

export class Reader {
  private at = 0;
  private readonly view: DataView;
  constructor(readonly bytes: Uint8Array<ArrayBuffer>) { this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
  get offset() { return this.at; }
  u32() { const v = this.view.getUint32(this.at); this.at += 4; return v; }
  i64() { const v = this.view.getBigInt64(this.at); this.at += 8; return v; }
  take(n: number) {
    if (this.at + n > this.bytes.length) throw new RangeError('short read');
    return this.bytes.slice(this.at, (this.at += n));
  }
  expect(value: number, what: string) {
    if (this.u32() !== value) throw new UnexpectedTransaction(`Unexpected ${what}.`);
  }
  account() {
    const type = this.u32();
    if (type === 0) return strkey(ACCOUNT, this.take(32));
    if (type !== 0x100) throw new UnexpectedTransaction('Unexpected account type.');
    const id = this.take(8);
    const payload = new Uint8Array(40);
    payload.set(this.take(32));
    payload.set(id, 32);
    return strkey(MUXED, payload);
  }
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function readPayment(xdr: string): PreparedPayment {
  try {
    const r = new Reader(fromBase64(xdr));
    r.expect(2, 'envelope type');
    const source = r.account();
    r.u32(); // fee
    r.i64(); // sequence number
    r.expect(1, 'preconditions');
    r.i64(); // earliest time
    const maxTime = Number(r.i64());
    r.expect(0, 'memo');
    r.expect(1, 'number of operations');
    r.expect(0, 'operation source');
    r.expect(1, 'operation type');
    const destination = r.account();
    r.expect(1, 'asset type');
    const assetCode = String.fromCharCode(...r.take(4)).replace(/\0+$/, '');
    r.expect(0, 'issuer type');
    const assetIssuer = strkey(ACCOUNT, r.take(32));
    const amount = r.i64();
    r.expect(0, 'operation tail');
    return { source, destination, assetCode, assetIssuer, amount, maxTime, body: r.bytes.slice(4, r.offset) };
  } catch (err) {
    if (err instanceof UnexpectedTransaction) throw err;
    throw new UnexpectedTransaction('The transaction could not be read.');
  }
}

/** Reads a prepared transaction and refuses it unless it pays exactly this invoice from this payer. */
export function checkPrepared(xdr: string, payer: string, { invoice, network }: Checkout): PreparedPayment {
  const p = readPayment(xdr);
  const ok = p.source === payer && p.destination === invoice.muxed_address && p.assetCode === 'USDC' &&
    p.assetIssuer === network.usdc_issuer && p.amount === toStroops(invoice.amount_usdc) && p.maxTime > 0;
  if (!ok) throw new UnexpectedTransaction('The transaction does not match this invoice.');
  return p;
}

/** True when a signed envelope still carries the transaction we asked the wallet to sign. */
export function sameTransaction(signedXdr: string, { body }: Pick<PreparedPayment, 'body'>): boolean {
  try {
    const signed = fromBase64(signedXdr).subarray(4);
    return signed.length > body.length && body.every((byte, i) => signed[i] === byte);
  } catch {
    return false;
  }
}

/** The network's transaction hash: SHA-256 over the network id, the envelope type and the body. */
export async function transactionHash({ body }: Pick<PreparedPayment, 'body'>, passphrase: string): Promise<string> {
  const networkId = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(passphrase)));
  const payload = new Uint8Array(36 + body.length);
  payload.set(networkId);
  payload[35] = 2;
  payload.set(body, 36);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', payload));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
