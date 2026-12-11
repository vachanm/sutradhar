import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, persist, type PersistOptions } from 'zustand/middleware';

/** Zustand persistence backed by AsyncStorage. */
export function persisted<T>(
  name: string,
  partialize?: PersistOptions<T, Partial<T>>['partialize'],
) {
  return {
    name: `sutradhar.${name}`,
    storage: createJSONStorage(() => AsyncStorage),
    partialize,
  } satisfies PersistOptions<T, Partial<T>>;
}

export { persist };
