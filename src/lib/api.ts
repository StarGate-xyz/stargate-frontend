export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

type Options = { method?: string; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal; onDate?: (serverNow: number) => void };

const TIMEOUT_MS = 25_000;

/** Calls the API on our own origin. The session cookie travels by itself; no token ever reaches JavaScript. */
export async function api<T>(path: string, { method = 'GET', body, headers, signal, onDate }: Options = {}): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'NETWORK', 'We could not reach Stargate. Check your connection and try again.');
  }
  const date = Date.parse(res.headers.get('date') ?? '');
  if (onDate && !Number.isNaN(date)) onDate(date);
  if (res.status === 204) return undefined as T;
  const json: unknown = await res.json().catch(() => undefined);
  if (res.ok && json !== undefined) return json as T;
  const error = (json as { error?: { code?: unknown; message?: unknown } } | undefined)?.error;
  throw new ApiError(
    res.status,
    typeof error?.code === 'string' ? error.code : 'UNAVAILABLE',
    typeof error?.message === 'string' ? error.message : 'Stargate is not responding right now. Try again in a moment.',
  );
}

export const messageOf = (err: unknown): string =>
  err instanceof ApiError ? err.message : 'Something went wrong. Try again.';
