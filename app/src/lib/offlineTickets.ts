import AsyncStorage from '@react-native-async-storage/async-storage';

import { ApiError, apiGet, apiPost } from './api';

/**
 * Door scanning that keeps working without network (CLAUDE.md §4.10):
 * the ticket list is downloaded when the scanner opens, scans are checked
 * against it locally if the server can't be reached, and queued scans are
 * synced (earliest wins) as soon as the network is back.
 */

export type CachedTicket = {
  qr_token: string;
  serial_no: string;
  admits: number;
  checked_in_at: string | null;
  customer_name: string | null;
};
type Cache = { show_id: string; downloaded_at: string; tickets: CachedTicket[] };
type QueuedScan = { qr_token: string; show_id: string; scanned_at: string };

const cacheKey = (showId: string) => `sutradhar.tickets.${showId}`;
const QUEUE_KEY = 'sutradhar.checkin-queue';

export type ScanOutcome = 'valid' | 'used' | 'invalid' | 'wrong_show';

export async function loadCache(showId: string): Promise<Cache | null> {
  const raw = await AsyncStorage.getItem(cacheKey(showId)).catch(() => null);
  return raw ? (JSON.parse(raw) as Cache) : null;
}

async function saveCache(cache: Cache) {
  await AsyncStorage.setItem(cacheKey(cache.show_id), JSON.stringify(cache));
}

/** Refresh the local ticket list; keeps the old one if offline. */
export async function downloadTickets(showId: string): Promise<Cache | null> {
  try {
    const res = await apiGet<{ tickets: CachedTicket[] }>(`/shows/${showId}/tickets`);
    const queued = new Set(
      (await getQueue()).filter((q) => q.show_id === showId).map((q) => q.qr_token),
    );
    const cache: Cache = {
      show_id: showId,
      downloaded_at: new Date().toISOString(),
      // Keep local check-ins that haven't synced yet.
      tickets: res.tickets.map((t) =>
        queued.has(t.qr_token) && !t.checked_in_at
          ? { ...t, checked_in_at: new Date().toISOString() }
          : t,
      ),
    };
    await saveCache(cache);
    return cache;
  } catch {
    return loadCache(showId);
  }
}

export async function getQueue(): Promise<QueuedScan[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY).catch(() => null);
  return raw ? (JSON.parse(raw) as QueuedScan[]) : [];
}

async function setQueue(q: QueuedScan[]) {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

/** Send queued offline scans. Returns how many are still waiting. */
export async function flushQueue(): Promise<number> {
  const q = await getQueue();
  if (q.length === 0) return 0;
  try {
    await apiPost('/tickets/check-in/batch', { items: q });
    await setQueue([]);
    return 0;
  } catch {
    return q.length;
  }
}

/** Pure: what the door should say for a token, given the local list. */
export function decideOffline(tickets: CachedTicket[], token: string): ScanOutcome {
  const t = tickets.find((x) => x.qr_token === token);
  if (!t) return 'invalid';
  return t.checked_in_at ? 'used' : 'valid';
}

/** Check one scanned code: server first, local list if the network is down. */
export async function checkIn(
  showId: string,
  token: string,
): Promise<{ result: ScanOutcome; offline: boolean; ticket?: CachedTicket }> {
  const cache = await loadCache(showId);
  try {
    const res = await apiPost<{ result: ScanOutcome }>('/tickets/check-in', {
      qr_token: token,
      show_id: showId,
    });
    if (cache && res.result === 'valid') {
      const t = cache.tickets.find((x) => x.qr_token === token);
      if (t) t.checked_in_at = new Date().toISOString();
      await saveCache(cache);
    }
    return {
      result: res.result,
      offline: false,
      ticket: cache?.tickets.find((x) => x.qr_token === token),
    };
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== 'network' || !cache) throw e;
    const result = decideOffline(cache.tickets, token);
    const ticket = cache.tickets.find((x) => x.qr_token === token);
    if (result === 'valid' && ticket) {
      ticket.checked_in_at = new Date().toISOString();
      await saveCache(cache);
      await setQueue([
        ...(await getQueue()),
        { qr_token: token, show_id: showId, scanned_at: ticket.checked_in_at },
      ]);
    }
    return { result, offline: true, ticket };
  }
}
