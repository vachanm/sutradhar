import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplashOverlay } from '@/components/splash-overlay';
import { ToastProvider } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { coreFonts, loadAllScriptFontsInBackground, loadScriptFonts } from '@/lib/fonts';
import { languageInfo } from '@/lib/languages';
import { queryClient } from '@/lib/query';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(coreFonts);
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (!ready) return;
    // The user's own script first (behind the splash), the rest in the background.
    loadScriptFonts(languageInfo(currentLanguage()).script).finally(() => {
      SplashScreen.hideAsync();
      loadAllScriptFontsInBackground();
    });
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.paper },
                animation: 'fade_from_bottom',
              }}
            />
            <SplashOverlay />
          </ToastProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
