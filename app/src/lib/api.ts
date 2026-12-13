import { File } from 'expo-file-system';

import { config } from './config';
import { useNetStatus } from './netStatus';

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

const SLOW_MS = 4_000;
const RETRY_STATUS = new Set([502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function once<T>(path: string, method: string, body: unknown, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // A request that takes a while (free server waking up) shows "Waking up the server…".
  let slow = false;
  const slowTimer = setTimeout(() => {
    slow = true;
    useNetStatus.getState().slowStart();
  }, SLOW_MS);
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
    clearTimeout(slowTimer);
    if (slow) useNetStatus.getState().slowEnd();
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

/**
 * fetch wrapper: JSON, auth header, timeout, friendly errors (CLAUDE.md §4.10).
 * Reads retry with backoff on network errors and 502/503/504 (a sleeping free server);
 * writes never retry by themselves, so nothing is booked or paid twice.
 */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 25_000 } = opts;
  const attempts = method === 'GET' ? 3 : 1;
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      // The first try of a read gets extra time: a free server can take ~1 min to wake.
      return await once<T>(path, method, body, i === 0 && method === 'GET' ? 70_000 : timeoutMs);
    } catch (e) {
      last = e;
      const retryable =
        e instanceof ApiError && (e.code === 'network' || RETRY_STATUS.has(e.status ?? 0));
      if (!retryable || i === attempts - 1) break;
      await sleep(800 * 2 ** i);
    }
  }
  throw last;
}

/** Multipart upload (photos, voice) with the session token. */
export async function apiUpload<T>(
  path: string,
  file: { uri: string; name: string; type: string },
  fields: Record<string, string> = {},
  timeoutMs = 60_000,
): Promise<T> {
  // Expo's fetch (the global one since SDK 54) can't send React Native's `{ uri }`
  // file parts; it sends anything with a bytes() method, so read the file ourselves.
  let part: { name: string; type: string; bytes: () => Promise<Uint8Array> };
  try {
    const local = new File(file.uri);
    if (!local.exists) throw new Error(`missing file ${file.uri}`);
    part = { name: file.name, type: file.type, bytes: () => local.bytes() };
  } catch (e) {
    if (__DEV__) console.warn('apiUpload: could not read file', e);
    throw new ApiError('file_unreadable', 'Could not read the file');
  }
  const form = new FormData();
  form.append('file', part as unknown as Blob);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      method: 'POST',
      signal: controller.signal,
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      body: form,
    });
  } catch (e) {
    if (__DEV__) console.warn(`apiUpload ${path} failed`, e);
    throw new ApiError('network', 'Could not reach the server');
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(err?.code ?? 'generic', err?.message ?? 'Upload failed', res.status);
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
