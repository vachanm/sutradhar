import { config } from './config';

/** Error from the API, with a machine code the UI maps to a translated message. */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status?: number,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setApiToken(token: string | null) {
  authToken = token;
}
export function getApiToken() {
  return authToken;
}
export function setOnUnauthorized(fn: (() => void) | null) {
  onUnauthorized = fn;
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
};

/** fetch wrapper: JSON, auth header, timeout, friendly errors. Retries/offline queue arrive in Phase 9. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 10_000 } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('network', 'Could not reach the server');
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    if (res.status === 401) onUnauthorized?.();
    const { code, message, ...extra } = err ?? {};
    throw new ApiError(code ?? 'generic', message ?? 'Request failed', res.status, extra);
  }
  return data as T;
}

export const apiGet = <T>(path: string, timeoutMs?: number) => api<T>(path, { timeoutMs });
export const apiPost = <T>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body });

export type Health = {
  status: 'ok';
  service: string;
  version: string;
  supabase: 'ok' | 'not_configured' | 'unreachable' | 'invalid_key';
};
