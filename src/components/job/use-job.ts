'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, messageOf } from '@/lib/api';
import type { JobView } from '@/lib/types';

const CALM_MS = 10_000;
const URGENT_MS = 3_000;

type State = { data?: JobView; missing?: boolean; error?: string; failures: number };

/** Loads a job and keeps it current. `urgent` while we wait for something the person just did. */
export function useJob(id: string, urgent: boolean) {
  const [state, setState] = useState<State>({ failures: 0 });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      clearTimeout(timer);
      try {
        const data = await api<JobView>(`/job/${encodeURIComponent(id)}`);
        if (!live) return;
        setState({ data, failures: 0 });
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiError && (err.status === 404 || err.code === 'VALIDATION_FAILED')) return setState({ missing: true, failures: 0 });
        setState((s) => ({ ...s, error: messageOf(err), failures: s.failures + 1 }));
      }
      clearTimeout(timer);
      timer = setTimeout(() => void read(), urgent ? URGENT_MS : CALM_MS);
    };
    const onVisible = () => { if (!document.hidden) void read(); };
    void read();
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [id, urgent, round]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { ...state, offline: state.failures >= 2, reload };
}
