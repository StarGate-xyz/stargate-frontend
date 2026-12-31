'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Checkout } from '@/lib/types';
import { isFinal, nextDelay, watchInvoice } from '@/lib/watch';

export type LoadState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; checkout: Checkout };

/** Loads an invoice and follows it until it is final. `clockOffset` corrects a payer's wrong clock using the server's. */
export function useInvoice(id: string, sent: boolean) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [offline, setOffline] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const watcher = useRef<ReturnType<typeof watchInvoice<Checkout>>>(undefined);
  const urgent = sent || (state.kind === 'ready' && state.checkout.invoice.cancelling);
  const wanted = useRef(urgent);

  useEffect(() => {
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const path = `/checkout/${encodeURIComponent(id)}`;
    const read = () => api<Checkout>(path, { onDate: (now) => { if (live) setClockOffset(now - Date.now()); } });
    const onVisible = () => { if (!document.hidden) watcher.current?.check(); };

    read().then((checkout) => {
      if (!live) return;
      setState({ kind: 'ready', checkout });
      if (isFinal(checkout.invoice.status)) return;
      watcher.current = watchInvoice<Checkout>({
        poll: async () => { const value = await read(); return { status: value.invoice.status, value }; },
        subscribe: (onStatus) => {
          const events = new EventSource(`/api/v1${path}/events`);
          events.addEventListener('status', (e) => {
            // The stream repeats "pending" on every connect. Only a change is worth an early read.
            if ((e as MessageEvent<string>).data.includes('"pending"')) return;
            // The server ends the stream here. Without this the browser would keep reconnecting.
            events.close();
            onStatus();
          });
          return () => events.close();
        },
        onValue: (value) => setState({ kind: 'ready', checkout: value }),
        onFailures: (count) => setOffline(count >= 2),
      });
      watcher.current.setUrgent(wanted.current);
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', onVisible);
    }, (err: unknown) => {
      if (!live) return;
      const missing = err instanceof ApiError && (err.status === 404 || err.code === 'VALIDATION_FAILED');
      if (!missing) again = setTimeout(() => setAttempt((n) => n + 1), nextDelay(attempt, true));
      setState(missing ? { kind: 'missing' } : { kind: 'error', message: err instanceof ApiError ? err.message : 'Something went wrong. Try again.' });
    });
    return () => {
      live = false;
      clearTimeout(again);
      watcher.current?.stop();
      watcher.current = undefined;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [id, attempt]);

  useEffect(() => {
    wanted.current = urgent;
    watcher.current?.setUrgent(urgent);
  }, [urgent]);

  const retry = useCallback(() => { setState({ kind: 'loading' }); setAttempt((n) => n + 1); }, []);
  return { state, offline, clockOffset, retry };
}

/** The current time, ticking once a second. Undefined until the page is interactive. */
export function useNow(): number | undefined {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const start = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => { clearTimeout(start); clearInterval(timer); };
  }, []);
  return now;
}

const TOUCH = '(pointer: coarse)';
const onTouchChange = (notify: () => void) => {
  const query = window.matchMedia(TOUCH);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
/** Phones and tablets, where browser extensions usually don't exist. */
export const useTouch = (): boolean => useSyncExternalStore(onTouchChange, () => window.matchMedia(TOUCH).matches, () => false);
