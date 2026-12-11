import { createContext, useContext, type ReactNode } from 'react';

export type UIMode = 'customer' | 'artist';

const UIModeContext = createContext<UIMode>('customer');

/** Artist mode = one type step larger and 56dp+ touch targets (CLAUDE.md §4). */
export function UIModeProvider({ mode, children }: { mode: UIMode; children: ReactNode }) {
  return <UIModeContext.Provider value={mode}>{children}</UIModeContext.Provider>;
}

export function useUIMode(): UIMode {
  return useContext(UIModeContext);
}
