import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { useMode } from '@/lib/mode';
import { useOnboarding } from '@/lib/onboarding';

/** Entry gate: onboarding (first launch) → sign-in → artist or customer side. */
export default function Index() {
  const authReady = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const profile = useAuth((s) => s.profile);
  const mode = useMode((s) => s.mode);
  const { hydrated, done } = useOnboarding();
  if (!authReady || !hydrated) return null;
  if (!done) return <Redirect href="/onboarding" />;
  if (!token) return <Redirect href="/sign-in" />;
  if (mode === 'guide' && profile?.guide_id) return <Redirect href="/guide-home" />;
  if (mode === 'artist') return <Redirect href={profile?.artist_id ? '/home' : '/artist-setup'} />;
  return <Redirect href="/explore" />;
}
