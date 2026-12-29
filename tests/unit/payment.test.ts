import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { formatRemaining, shorten } from '@/lib/format';
import { lookupTransaction, submitTransaction } from '@/lib/horizon';
import { problemBeforeSubmit, problemFromHorizon } from '@/lib/problems';
import { paymentUri, PUBLIC_PASSPHRASE } from '@/lib/sep7';
import { canNoLongerLand } from '@/lib/submission';
import { WalletError } from '@/lib/wallets';
import { checkout, ISSUER } from './fixtures';

afterEach(() => vi.unstubAllGlobals());
const answer = (...responses: (() => Response)[]) => {
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => (responses.length > 1 ? responses.shift()! : responses[0]!)());
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status });
const refused = (transaction: string, operations?: string[]) => json(400, { extras: { result_codes: { transaction, operations } } });
const HASH = 'ab'.repeat(32);

describe('SEP-0007 link', () => {
  it('carries the exact payment', () => {
    const uri = new URL(paymentUri(checkout));
    expect(uri.protocol + uri.pathname).toBe('web+stellar:pay');
    expect(Object.fromEntries(uri.searchParams)).toEqual({
      destination: checkout.invoice.muxed_address, amount: '12.5', asset_code: 'USDC', asset_issuer: ISSUER, network_passphrase: 'Test SDF Network ; September 2015',
    });
    expect(paymentUri(checkout)).toContain('Test%20SDF%20Network%20%3B%20September%202015');
  });
  it('leaves the passphrase out on the public network', () =>
    expect(paymentUri({ ...checkout, network: { ...checkout.network, name: 'public', passphrase: PUBLIC_PASSPHRASE } })).not.toContain('passphrase'));
});

describe('submitting to Horizon', () => {
  const submit = () => submitTransaction('https://h.example/', 'AAA+/=', HASH, 0);
  it('posts the signed transaction once, encoded', async () => {
    const fetch = answer(json(200, { successful: true }));
    expect(await submit()).toEqual({ kind: 'accepted' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toBe('https://h.example/transactions');
    expect(fetch.mock.calls[0]![1]!.body).toBe('tx=AAA%2B%2F%3D');
  });
  it('reports refusals with their codes', async () => {
    answer(refused('tx_failed', ['op_underfunded']));
    expect(await submit()).toEqual({ kind: 'failed', codes: ['tx_failed', 'op_underfunded'] });
  });
  it.each([429, 500, 503, 504])('treats HTTP %i as unknown, never as failed', async (status) => {
    answer(json(status, {}));
    expect(await submit()).toEqual({ kind: 'unknown' });
  });
  it('treats a dropped connection as unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    expect(await submit()).toEqual({ kind: 'unknown' });
  });
  it('asks the ledger before believing tx_bad_seq', async () => {
    answer(refused('tx_bad_seq'), json(200, { successful: true }));
    expect(await submit()).toEqual({ kind: 'accepted' });
    answer(refused('tx_bad_seq'), json(404, {}));
    expect(await submit()).toEqual({ kind: 'unknown' }); // Horizon may just be behind
    answer(refused('tx_bad_seq'), json(200, { successful: false }));
    expect(await submit()).toEqual({ kind: 'failed', codes: ['tx_bad_seq'] });
    answer(refused('tx_bad_seq'), json(500, {}));
    expect(await submit()).toEqual({ kind: 'unknown' });
  });
  it('tells apart applied, failed, absent and unreachable', async () => {
    const outcomes = [json(200, { successful: true }), json(200, { successful: false }), json(404, {}), json(502, {})];
    const seen = [];
    for (const o of outcomes) { answer(o); seen.push(await lookupTransaction('https://h.example', HASH)); }
    expect(seen).toEqual(['applied', 'failed', 'absent', 'unreachable']);
  });
});

it('only calls a transaction lost well after its time bound', () => {
  expect(canNoLongerLand(1000, 1_000_000)).toBe(false);
  expect(canNoLongerLand(1000, 1_059_000)).toBe(false);
  expect(canNoLongerLand(1000, 1_061_000)).toBe(true);
});

describe('explaining problems', () => {
  it.each(['INVOICE_NOT_PAYABLE', 'PAYER_BLOCKED', 'INVALID_ADDRESS', 'PAYER_ACCOUNT_NOT_FOUND', 'PAYER_NO_USDC_TRUSTLINE', 'PAYER_INSUFFICIENT_USDC', 'COMPLIANCE_UNAVAILABLE', 'HORIZON_UNAVAILABLE', 'RATE_LIMITED', 'NETWORK'])(
    'has specific words for %s', (code) => {
      const p = problemBeforeSubmit(new ApiError(422, code, 'x'), 'freighter', 'testnet');
      expect(p.title).not.toBe('That didn’t work');
      expect(p.title + p.body).not.toContain(code);
    });
  it('covers every wallet problem', () => {
    for (const problem of ['not_installed', 'rejected', 'wrong_network', 'popup_blocked', 'failed'] as const) {
      expect(problemBeforeSubmit(new WalletError(problem), 'albedo', 'testnet').title).not.toBe('That didn’t work');
    }
    expect(problemBeforeSubmit(new WalletError('wrong_network'), 'freighter', 'testnet').title).toBe('Switch Freighter to Testnet');
  });
  it('falls back safely', () => expect(problemBeforeSubmit(new Error('?'), 'freighter', 'testnet').body).toContain('Nothing was sent'));
  it('always says no money left after a refusal', () => {
    for (const code of ['tx_too_late', 'op_underfunded', 'tx_insufficient_balance', 'tx_insufficient_fee', 'tx_bad_auth', 'op_line_full', 'something_new']) {
      expect(problemFromHorizon([code]).body).toContain('no USDC left your wallet');
    }
  });
});

it('shortens long values', () => {
  expect(shorten('abcdefghijklmnopqrst')).toBe('abcdef…opqrst');
  expect(shorten('abcdefghijklmnopqrst', 8, 0)).toBe('abcdefgh…');
  expect(shorten('short')).toBe('short');
});

it('formats the countdown', () => {
  expect(formatRemaining(249_000)).toBe('4:09');
  expect(formatRemaining(3_729_000)).toBe('1:02:09');
  expect(formatRemaining(183_600_000)).toBe('2 days 3 h');
  expect(formatRemaining(-5)).toBe('0:00');
});
