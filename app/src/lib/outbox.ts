import AsyncStorage from '@react-native-async-storage/async-storage';

import { ApiError, api } from './api';
import { useNetStatus } from './netStatus';

/**
 * Small offline queue for low-risk writes (save, follow, review, mark read): if the phone is
 * offline the write is kept and sent later (CLAUDE.md §4.10). Money / approvals never queue.
 */
type Item = {
  path: string;
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  at: number;
};
const KEY = 'sutradhar.outbox';

async function load(): Promise<Item[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as Item[];
  } catch {
    return [];
  }
}

async function save(items: Item[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(items));
  useNetStatus.getState().set({ queued: items.length });
}

/** Send now, or keep for later if offline. Returns 'sent' | 'queued'. */
export async function sendOrQueue(
  path: string,
  method: Item['method'],
  body?: unknown,
): Promise<'sent' | 'queued'> {
  try {
    await api(path, { method, body });
    return 'sent';
  } catch (e) {
    if (e instanceof ApiError && e.code === 'network') {
      const items = await load();
      // Same target twice (e.g. save then unsave): keep only the latest intent.
      await save([...items.filter((x) => x.path !== path), { path, method, body, at: Date.now() }]);
      return 'queued';
    }
    throw e;
  }
}

let flushing = false;

/** Try everything in the queue; keeps what still can't be sent. */
export async function flushOutbox() {
  if (flushing) return;
  flushing = true;
  try {
    const items = await load();
    const left: Item[] = [];
    for (const it of items) {
      try {
        await api(it.path, { method: it.method, body: it.body });
      } catch (e) {
        if (e instanceof ApiError && e.code === 'network') left.push(it);
        // other errors (e.g. already done) are dropped: the server has the final word
      }
    }
    await save(left);
  } finally {
    flushing = false;
  }
}

export async function initOutbox() {
  useNetStatus.getState().set({ queued: (await load()).length });
}
