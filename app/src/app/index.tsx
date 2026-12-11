import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { useOnboarding } from '@/lib/onboarding';

/** Entry gate: onboarding (first launch) → sign-in → customer tabs. */
export default function Index() {
  const authReady = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const { hydrated, done } = useOnboarding();
  if (!authReady || !hydrated) return null;
  if (!done) return <Redirect href="/onboarding" />;
  if (!token) return <Redirect href="/sign-in" />;
  return <Redirect href="/explore" />;
}
