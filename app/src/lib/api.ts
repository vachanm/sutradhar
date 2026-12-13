import { File } from 'expo-file-system';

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
