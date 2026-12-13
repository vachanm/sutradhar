import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/ui';
import { useNetStatus } from '@/lib/netStatus';
import { flushOutbox, initOutbox } from '@/lib/outbox';
import { colors, spacing } from '@/lib/theme';

/** Offline / waking-up / will-send status, plus sending the outbox when back online. */
export function NetworkBar() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { online, slow, queued, set } = useNetStatus();

  useEffect(() => {
    initOutbox();
    onlineManager.setEventListener((setOnline) =>
      NetInfo.addEventListener((s) => {
        const on = s.isConnected !== false && s.isInternetReachable !== false;
        set({ online: on });
        setOnline(on);
        if (on) flushOutbox();
      }),
    );
  }, [set]);

  const msg = !online
    ? queued
      ? t('net.offlineQueued', { count: queued })
      : t('net.offline')
    : slow
      ? t('net.waking')
      : null;
  if (!msg) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.bar, { top: insets.top + 4 }, !online ? styles.off : styles.slow]}>
      <Icon name={!online ? 'wifi-off' : 'timer-sand'} size={16} color="white" />
      <Text variant="label" weight="bold" color="white" numberOfLines={1}>
        {msg}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    zIndex: 1000,
    elevation: 20,
  },
  off: { backgroundColor: colors.ink },
  slow: { backgroundColor: colors.brassDark },
});
