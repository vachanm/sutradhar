import Constants from 'expo-constants';

const BACKEND_PORT = 8000;

/**
 * Where the FastAPI backend lives.
 * 1. EXPO_PUBLIC_API_URL if set (deployed backend, or a tunnel URL).
 * 2. Otherwise, during development, the same LAN IP the Expo dev server
 *    is on (the laptop), port 8000 — so the phone needs no manual setup.
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.20:8081"
  const host = hostUri?.split(':')[0];
  if (host) return `http://${host}:${BACKEND_PORT}`;

  return `http://localhost:${BACKEND_PORT}`;
}

/** Accept a pasted dashboard link and turn it into the project API URL. */
export function normaliseSupabaseUrl(value: string): string {
  const v = value.trim().replace(/\/$/, '');
  const m = v.match(/^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  return m ? `https://${m[1]}.supabase.co` : v;
}

export const config = {
  apiUrl: resolveApiUrl(),
  supabaseUrl: normaliseSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''),
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
} as const;
