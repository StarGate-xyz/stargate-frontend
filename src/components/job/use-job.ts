'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import type { JobView } from '@/lib/types';
import { useNow } from '@/app/pay/[id]/use-invoice';

const CALM_MS = 10_000;
const URGENT_MS = 3_000;

type State = { data?: JobView; missing?: boolean; error?: string; failures: number };

/** Loads a job and keeps it current. `now` is the server's time, because a deadline must not depend on this device's clock. `urgent` while we wait for something the person just did. */
export function useJob(id: string, urgent: boolean) {
  const [state, setState] = useState<State>({ failures: 0 });
  const [round, setRound] = useState(0);
  const [clockOffset, setClockOffset] = useState(0);
  const local = useNow();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    const read = async () => {
      // One at a time, so a slow old answer can never replace a newer one.
      if (running) return;
      running = true;
      clearTimeout(timer);
      try {
        const data = await api<JobView>(`/job/${encodeURIComponent(id)}`, { onDate: (server) => { if (live) setClockOffset(server - Date.now()); } });
        if (!live) return;
        setState({ data, failures: 0 });
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiError && (err.status === 404 || err.code === 'VALIDATION_FAILED')) return setState({ missing: true, failures: 0 });
        setState((s) => ({ ...s, error: messageOf(err), failures: s.failures + 1 }));
      } finally { running = false; }
      clearTimeout(timer);
      timer = setTimeout(() => void read(), urgent ? URGENT_MS : CALM_MS);
    };
    const onVisible = () => { if (!document.hidden) void read(); };
    void read();
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [id, urgent, round]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { ...state, now: local === undefined ? undefined : local + clockOffset, offline: state.failures >= 2, reload };
}
