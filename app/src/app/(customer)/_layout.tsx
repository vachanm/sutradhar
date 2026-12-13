import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/features/customer/TabBar';
import { useAuth } from '@/lib/auth';

export default function CustomerLayout() {
  const ready = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  if (!ready) return null; // deep links: wait for the saved sign-in
  if (!token) return <Redirect href="/sign-in" />;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="tickets" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
