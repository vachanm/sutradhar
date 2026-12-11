import { create } from 'zustand';

import { persist, persisted } from './persist';

export const INTERESTS = [
  { key: 'dance', icon: 'mohiniyattam', artForms: ['mohiniyattam', 'kathakali', 'dollu-kunitha'] },
  { key: 'martial', icon: 'kalaripayattu', artForms: ['kalaripayattu'] },
  { key: 'theatre', icon: 'yakshagana', artForms: ['yakshagana', 'kathakali'] },
  { key: 'crafts', icon: 'craft', artForms: ['channapatna-toys'] },
  { key: 'music', icon: 'music', artForms: ['dollu-kunitha'] },
  { key: 'walks', icon: 'walk', artForms: [] },
] as const;
export type Interest = (typeof INTERESTS)[number]['key'];

type OnboardingState = {
  done: boolean;
  interests: Interest[];
  hydrated: boolean;
  finish: (interests: Interest[]) => void;
  reset: () => void;
};

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      done: false,
      interests: [],
      hydrated: false,
      finish: (interests) => set({ done: true, interests }),
      reset: () => set({ done: false, interests: [] }),
    }),
    {
      ...persisted<OnboardingState>('onboarding', (s) => ({
        done: s.done,
        interests: s.interests,
      })),
      onRehydrateStorage: () => () => useOnboarding.setState({ hydrated: true }),
    },
  ),
);
