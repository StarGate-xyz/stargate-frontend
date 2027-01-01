import { describe, expect, it } from 'vitest';
import { doubtful, finished, past } from '@/lib/job-state';
import { problemFromStep } from '@/lib/problems';
import type { Job } from '@/lib/types';

const NOW = Date.parse('2026-12-31T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const job = (change: Partial<Job> = {}) => ({ status: 'locked', problem: null, freelancer_due: '0.0000000', client_due: '0.0000000', synced_at: ago(5_000), ...change }) as Job;

describe('whether a job’s state can be trusted', () => {
  it.each<[string, boolean, Partial<Job>, number | undefined, boolean]>([
    ['just read', false, {}, NOW, false], ['read two minutes ago', false, { synced_at: ago(120_000) }, NOW, false],
    ['read longer ago', true, { synced_at: ago(120_001) }, NOW, false], ['never read', true, { synced_at: null }, NOW, false],
    ['Stargate is unreachable', true, {}, NOW, true], ['time not known yet', true, {}, undefined, false],
    ['finished long ago', false, { status: 'settled', synced_at: ago(9e9) }, NOW, true],
  ])('%s: doubtful is %s', (_, expected, change, now, offline) => expect(doubtful(job(change), now, offline)).toBe(expected));

  it('a deadline has passed from its exact second on', () => {
    expect([past(ago(0), NOW), past(ago(-1), NOW), past(null, NOW), past(ago(9), undefined)]).toEqual([true, false, false, false]);
  });
});

describe('when a sent step is over', () => {
  it.each<[string, Partial<Job>, boolean]>([
    ['approve', { status: 'delivered' }, false], ['approve', { status: 'disputed' }, false], ['approve', { status: 'settled' }, true],
    ['deliver', {}, false], ['deliver', { status: 'delivered' }, true], ['deliver', { status: 'settled' }, true],
    ['dispute', { status: 'delivered' }, false], ['dispute', { status: 'disputed' }, true],
    ['lock', { status: 'waiting' }, false], ['lock', {}, true], ['lock', { status: 'waiting', problem: 'client_blocked' }, true],
    ['refund', { status: 'waiting', problem: 'client_blocked' }, false], ['refund', { status: 'settled' }, true],
    ['withdraw', { status: 'settled', freelancer_due: '5.0000000' }, false], ['withdraw', { status: 'settled' }, true],
  ])('%s with %o: %s', (action, change, expected) => expect(finished(action, job(change), job({ status: 'settled', freelancer_due: '5.0000000' }))).toBe(expected));
});

it('a refused step says what did not happen, not that a payment failed', () => {
  expect(problemFromStep('deliver', ['tx_failed']).body).toMatch(/^The lessons were not marked as finished\. The course may have moved on/);
  expect(problemFromStep('lock', ['tx_too_late']).body).toContain('no USDC left your wallet');
  for (const code of ['tx_failed', 'tx_insufficient_balance', 'tx_insufficient_fee', 'tx_bad_auth']) expect(problemFromStep('refund', [code]).body).toMatch(/^The money was not given back\./);
});
