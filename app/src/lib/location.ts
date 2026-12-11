import * as Location from 'expo-location';
import { create } from 'zustand';

import { persist, persisted } from './persist';

export type Coords = { lat: number; lng: number };

/** Demo places (the four seed regions). The tourist demo runs "in Munnar" from anywhere. */
export const PLACES = {
  munnar: { name: 'Munnar', lat: 10.0889, lng: 77.0595 },
  kochi: { name: 'Kochi', lat: 9.9658, lng: 76.2421 },
  udupi: { name: 'Udupi', lat: 13.3409, lng: 74.7421 },
  mysuru: { name: 'Mysuru', lat: 12.2958, lng: 76.6394 },
} as const;
export type PlaceKey = keyof typeof PLACES;

type LocationState = {
  source: 'gps' | 'place';
  place: PlaceKey;
  gps: Coords | null;
  setPlace: (p: PlaceKey) => void;
  enableGps: () => Promise<boolean>;
};

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      source: 'place',
      place: 'munnar',
      gps: null,
      setPlace: (place) => set({ source: 'place', place }),
      enableGps: async () => {
        const coords = await currentCoords();
        if (!coords) return false;
        set({ source: 'gps', gps: coords });
        return true;
      },
    }),
    persisted<LocationState>('location', (s) => ({ source: s.source, place: s.place, gps: s.gps })),
  ),
);

/** Ask permission (with our explanation shown first) and read a position quickly. */
export async function currentCoords(): Promise<Coords | null> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') status = (await Location.requestForegroundPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 });
    const pos =
      last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}

/** Where to search from, and a label for it. */
export function useSearchPoint(): Coords & { label: string | null } {
  const { source, place, gps } = useLocationStore();
  if (source === 'gps' && gps) return { ...gps, label: null };
  const p = PLACES[place];
  return { lat: p.lat, lng: p.lng, label: p.name };
}
