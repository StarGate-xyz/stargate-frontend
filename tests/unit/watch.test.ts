import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { InvoiceStatus } from '@/lib/types';
import { nextDelay, watchInvoice } from '@/lib/watch';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(answers: (InvoiceStatus | Error)[]) {
  const poll = vi.fn(async () => {
    const next = answers.length > 1 ? answers.shift()! : answers[0]!;
    if (next instanceof Error) throw next;
    return { status: next, value: next };
  });
  const closed = vi.fn();
  let event = () => {};
  const onValue = vi.fn();
  const onFailures = vi.fn();
  const watcher = watchInvoice({ poll, subscribe: (fire) => { event = fire; return closed; }, onValue, onFailures });
  return { poll, closed, onValue, onFailures, watcher, event: () => event() };
}

it('backs off and caps', () => {
  expect([0, 1, 2, 3, 50].map((n) => nextDelay(n, true))).toEqual([4000, 8000, 16000, 30000, 30000]);
  expect([0, 1, 2].map((n) => nextDelay(n, false))).toEqual([12000, 24000, 30000]);
});

it('polls when events never come, and stops on a final status', async () => {
  const t = setup(['pending', 'paid']);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(t.onValue).toHaveBeenLastCalledWith('pending');
  await vi.advanceTimersByTimeAsync(12_000);
  expect(t.onValue).toHaveBeenLastCalledWith('paid');
  expect(t.closed).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(300_000);
  expect(t.poll).toHaveBeenCalledTimes(2);
});

it('treats an event as a reason to read, not as the truth', async () => {
  const t = setup(['pending']);
  t.event();
  await vi.advanceTimersByTimeAsync(0);
  expect(t.poll).toHaveBeenCalledOnce();
  expect(t.onValue).toHaveBeenCalledWith('pending');
  t.watcher.stop();
});

it('keeps going through failures and reports them', async () => {
  const t = setup([new Error('down'), new Error('down'), 'paid']);
  await vi.advanceTimersByTimeAsync(12_000 + 24_000 + 30_000);
  expect(t.onFailures.mock.calls.map(([n]) => n)).toEqual([1, 2, 0]);
  expect(t.onValue).toHaveBeenCalledWith('paid');
});

it('reads at once when it becomes urgent, and never after stop', async () => {
  const t = setup(['pending']);
  t.watcher.setUrgent(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(t.poll).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(4_000);
  expect(t.poll).toHaveBeenCalledTimes(2);
  t.watcher.stop();
  t.event();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(t.poll).toHaveBeenCalledTimes(2);
});
