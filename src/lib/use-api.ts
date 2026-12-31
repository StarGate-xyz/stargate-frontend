'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, messageOf } from './api';

/** Where to send someone whose session ended, keeping their place. */
export const loginPath = (): string => {
  const here = window.location.pathname + window.location.search;
  return here === '/dashboard' ? '/login' : `/login?next=${encodeURIComponent(here)}`;
};

/** Only paths inside the dashboard are followed after login. */
export const safeNext = (next: string | null | undefined): string =>
  next && /^\/dashboard(?:[/?]|$)/.test(next) && !next.includes('\\') && !next.includes('//') ? next : '/dashboard';

type State<T> = { path: string; data?: T; error?: string; code?: string; settled: number };

/** Reads from the API with the session cookie. `settled` counts finished reads, for polling. An ended session goes to the login page. */
export function useApi<T>(path: string) {
  const router = useRouter();
  const [state, setState] = useState<State<T>>({ path, settled: 0 });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    api<T>(path, { signal: abort.signal }).then(
      (data) => setState((s) => ({ path, data, settled: s.settled + 1 })),
      (err: unknown) => {
        if (abort.signal.aborted) return;
        if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') return router.replace(loginPath());
        // Keep what is on screen when a refresh fails.
        setState((s) => ({ path, data: s.path === path ? s.data : undefined, error: messageOf(err), code: err instanceof ApiError ? err.code : undefined, settled: s.settled + 1 }));
      },
    );
    return () => abort.abort();
  }, [path, attempt, router]);

  const reload = useCallback(() => {
    setState((s) => ({ ...s, error: undefined, code: undefined }));
    setAttempt((n) => n + 1);
  }, []);
  const setData = useCallback((data: T) => setState((s) => ({ ...s, path, data })), [path]);
  const current: State<T> = state.path === path ? state : { path, settled: state.settled };
  return { data: current.data, error: current.error, code: current.code, settled: current.settled, reload, setData };
}

/** Runs a change against the API, with a busy flag and an error sentence. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [code, setCode] = useState<string>();
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    setCode(undefined);
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'UNAUTHENTICATED') return router.replace(loginPath());
      setError(messageOf(err));
      setCode(err instanceof ApiError ? err.code : undefined);
    } finally {
      setBusy(false);
    }
  }, [router]);
  return { busy, error, code, run };
}
