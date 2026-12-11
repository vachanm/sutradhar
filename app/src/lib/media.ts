import type { ImageSource } from 'expo-image';

/** Our own bundled photos, referenced from seed data as "asset:<name>". */
const BUNDLED: Record<string, number> = {
  'kalari-fire-rings': require('@/assets/images/photos/kalari-fire-rings.jpg'),
  'kalari-sparks': require('@/assets/images/photos/kalari-sparks.jpg'),
  'kalari-urumi': require('@/assets/images/photos/kalari-urumi.jpg'),
  'kalari-weapons': require('@/assets/images/photos/kalari-weapons.jpg'),
  'kalari-ticket': require('@/assets/images/photos/kalari-ticket.jpg'),
};

/** Resolve a media reference; undefined means "use the art-form illustration". */
export function mediaSource(ref: string | null | undefined): ImageSource | number | undefined {
  if (!ref) return undefined;
  if (ref.startsWith('asset:')) return BUNDLED[ref.slice(6)];
  if (/^https?:\/\//.test(ref)) return { uri: ref };
  return undefined;
}
