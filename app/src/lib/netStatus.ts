import { create } from 'zustand';

/** App-wide network state for the status bar (CLAUDE.md §4.10). */
export const useNetStatus = create<{
  online: boolean;
  /** Requests that have been waiting > 4 s (e.g. the free server waking up). */
  slow: number;
  /** Writes saved offline, waiting to be sent. */
  queued: number;
  set: (p: Partial<{ online: boolean; slow: number; queued: number }>) => void;
  slowStart: () => void;
  slowEnd: () => void;
}>((set) => ({
  online: true,
  slow: 0,
  queued: 0,
  set: (p) => set(p),
  slowStart: () => set((s) => ({ slow: s.slow + 1 })),
  slowEnd: () => set((s) => ({ slow: Math.max(0, s.slow - 1) })),
}));
