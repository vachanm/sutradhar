import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { ARTIST_TABS, TabBar } from '@/features/customer/TabBar';
import { useAuth } from '@/lib/auth';
import { UIModeProvider } from '@/lib/ui-mode';

export default function ArtistLayout() {
  const ready = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const artistId = useAuth((s) => s.profile?.artist_id);
  if (!ready) return null; // deep links: wait for the saved sign-in
  if (!token) return <Redirect href="/sign-in" />;
  if (!artistId) return <Redirect href="/artist-setup" />;
  return (
    <UIModeProvider mode="artist">
      <Tabs
        tabBar={(props) => <TabBar {...props} tabs={ARTIST_TABS} large />}
        screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="home" />
        <Tabs.Screen name="shows" />
        <Tabs.Screen name="earnings" />
        <Tabs.Screen name="more" />
      </Tabs>
    </UIModeProvider>
  );
}
