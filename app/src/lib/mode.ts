import { create } from 'zustand';

import { persist, persisted } from './persist';

export type AppMode = 'customer' | 'artist' | 'guide';

type ModeState = {
  mode: AppMode;
  /** Chosen on the onboarding "who are you" step; null until then. */
  intent: 'customer' | 'artist' | null;
  setMode: (m: AppMode) => void;
  setIntent: (m: 'customer' | 'artist') => void;
};

/** Which side of the app is showing. Switchable in settings (CLAUDE.md §1). */
export const useMode = create<ModeState>()(
  persist(
    (set) => ({
      mode: 'customer',
      intent: null,
      setMode: (mode) => set({ mode }),
      setIntent: (intent) => set({ intent, mode: intent }),
    }),
    persisted<ModeState>('mode', (s) => ({ mode: s.mode, intent: s.intent })),
  ),
);
