import { create } from 'zustand';

import { persist, persisted } from './persist';

export type ReferralInfo = { code: string; name: string; type: 'driver' | 'hotel' | 'homestay' };

/** The partner (driver / hotel / homestay) whose QR the customer scanned last. */
export const useReferral = create<{
  ref: ReferralInfo | null;
  set: (r: ReferralInfo | null) => void;
}>()(
  persist(
    (set) => ({ ref: null, set: (ref) => set({ ref }) }),
    persisted('referral', (s) => ({ ref: s.ref })),
  ),
);

/** "sutradhar://ref/SURESH-TAXI", "https://…/ref/SURESH-TAXI" or just "SURESH-TAXI". */
export function parseReferral(data: string): string | null {
  const m = data.match(/ref\/([A-Za-z0-9-]{3,40})/);
  if (m) return m[1].toUpperCase();
  const plain = data.trim();
  return /^[A-Za-z0-9-]{3,40}$/.test(plain) ? plain.toUpperCase() : null;
}

export const referralLink = (code: string) => `sutradhar://ref/${code}`;
