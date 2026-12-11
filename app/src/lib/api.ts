import { config } from './config';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Small fetch wrapper with a timeout. Grows retries/offline queue in Phase 9. */
export async function apiGet<T>(path: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${config.apiUrl}${path}`, { signal: controller.signal });
    if (!res.ok) throw new ApiError(`Request failed`, res.status);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Could not reach the server');
  } finally {
    clearTimeout(timer);
  }
}

export type Health = {
  status: 'ok';
  service: string;
  version: string;
  supabase: 'ok' | 'not_configured' | 'unreachable' | 'invalid_key';
};
