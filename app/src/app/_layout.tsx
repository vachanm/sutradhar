import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NetworkBar } from '@/components/NetworkBar';
import { SplashOverlay } from '@/components/splash-overlay';
import { ToastProvider } from '@/components/ui';
import { currentLanguage, restoreLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { coreFonts, loadAllScriptFontsInBackground, loadScriptFonts } from '@/lib/fonts';
import { languageInfo } from '@/lib/languages';
import { useNotificationsRuntime } from '@/lib/notifications';
import { PERSIST_MAX_AGE, persister, queryClient } from '@/lib/query';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(coreFonts);
  const ready = fontsLoaded || !!fontError;
  // Screens opened straight from a notification must not call the API before the saved
  // sign-in is loaded (a 401 there would sign the person out).
  const authReady = useAuth((s) => s.hydrated);

  useEffect(() => {
    if (!ready) return;
    // Behind the splash: saved session, saved language, then the user's own script font.
    (async () => {
      await Promise.all([useAuth.getState().hydrate(), restoreLanguage()]);
      await loadScriptFonts(languageInfo(currentLanguage()).script);
    })().finally(() => {
      SplashScreen.hideAsync();
      loadAllScriptFontsInBackground();
    });
  }, [ready]);

  if (!ready || !authReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister, maxAge: PERSIST_MAX_AGE, buster: 'v1' }}>
          <ToastProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.paper },
                animation: 'fade_from_bottom',
              }}
            />
            <NotificationsRuntime />
            <NetworkBar />
            <SplashOverlay />
          </ToastProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Push/poll/tap handling for notifications (needs the query client, so it lives inside it). */
function NotificationsRuntime() {
  useNotificationsRuntime();
  return null;
}
