import type { InvoiceStatus } from './types';

export const isFinal = (status: InvoiceStatus): boolean => status !== 'pending';

const URGENT_MS = 4_000;
const IDLE_MS = 12_000;
const MAX_MS = 30_000;

/** Exponential backoff on failures, capped. Quicker while a payment is on its way. */
export const nextDelay = (failures: number, urgent: boolean): number =>
  Math.min((urgent ? URGENT_MS : IDLE_MS) * 2 ** Math.min(failures, 10), MAX_MS);

type Deps<T> = {
  /** Reads the invoice. The answer to this call is the only thing the page believes. */
  poll: () => Promise<{ status: InvoiceStatus; value: T }>;
  /** Opens the event stream and returns a function that closes it. Events only trigger an early read. */
  subscribe: (onStatus: () => void) => () => void;
  onValue: (value: T) => void;
  onFailures: (count: number, err: unknown) => void;
};

/** Watches one invoice until it reaches a final status. */
export function watchInvoice<T>({ poll, subscribe, onValue, onFailures }: Deps<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let urgent = false;
  let running = false;
  let again = false;
  let stopped = false;

  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    close();
  };
  const read = async () => {
    if (stopped) return;
    if (running) { again = true; return; }
    clearTimeout(timer);
    running = true;
    again = false;
    try {
      const { status, value } = await poll();
      if (stopped) return;
      failures = 0;
      onFailures(0, undefined);
      onValue(value);
      if (isFinal(status)) return stop();
    } catch (err) {
      if (stopped) return;
      failures += 1;
      onFailures(failures, err);
    } finally {
      running = false;
    }
    if (stopped) return;
    timer = setTimeout(() => void read(), again ? 0 : nextDelay(failures, urgent));
  };
  const close = subscribe(() => void read());
  timer = setTimeout(() => void read(), nextDelay(0, urgent));

  return {
    stop,
    check: () => void read(),
    setUrgent(value: boolean) {
      if (urgent === value) return;
      urgent = value;
      if (value) void read();
    },
  };
}
