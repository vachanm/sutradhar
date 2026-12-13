import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api';

const DAY = 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // api() already retries network blips; here only retry once more for flaky phones.
      retry: (count, e) => count < 1 && !(e instanceof ApiError && e.status && e.status < 500),
      staleTime: 30_000,
      // Keep last-known data for a day so screens still show something offline (§4.10).
      gcTime: DAY,
      networkMode: 'offlineFirst',
    },
  },
});

/** Saves the query cache on the phone; restored on next launch (shown while refetching). */
export const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'sutradhar.query-cache',
  throttleTime: 2_000,
});

export const PERSIST_MAX_AGE = DAY;
