import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, QRScannerView, Text, type ScanResult } from '@/components/ui';
import { checkIn, downloadTickets, flushQueue, getQueue } from '@/lib/offlineTickets';
import { colors, radius, spacing } from '@/lib/theme';
import { UIModeProvider } from '@/lib/ui-mode';

/** Door scanner: online first, falls back to the downloaded ticket list. */
export default function Scan() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [total, setTotal] = useState<number | null>(null);
  const [inCount, setInCount] = useState(0);
  const [queued, setQueued] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const left = await flushQueue();
      const cache = await downloadTickets(id);
      if (!alive) return;
      setQueued(left);
      if (cache) {
        setTotal(cache.tickets.reduce((a, x) => a + x.admits, 0));
        setInCount(cache.tickets.filter((x) => x.checked_in_at).reduce((a, x) => a + x.admits, 0));
      }
    })();
    return () => {
      alive = false;
      qc.invalidateQueries({ queryKey: ['managed-show', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    };
  }, [id, qc]);

  const onScan = async (data: string): Promise<ScanResult> => {
    const res = await checkIn(id, data.trim());
    setOffline(res.offline);
    if (res.result === 'valid') setInCount((n) => n + (res.ticket?.admits ?? 1));
    setQueued((await getQueue()).length);
    if (!res.offline) flushQueue().then(setQueued);
    return res.result === 'wrong_show' ? 'invalid' : res.result;
  };

  return (
    <UIModeProvider mode="artist">
      <View style={{ flex: 1, backgroundColor: colors.ink }}>
        <QRScannerView onScan={onScan} onClose={() => router.back()} />
        <View pointerEvents="none" style={[styles.top, { top: insets.top + spacing.md }]}>
          <View style={styles.pill}>
            <Text variant="title" color="paper">
              {total == null ? '…' : t('scan.counter', { in: inCount, total })}
            </Text>
          </View>
          {(offline || queued > 0) && (
            <Badge kind="warning" icon="wifi-off" label={t('scan.offline', { count: queued })} />
          )}
        </View>
      </View>
    </UIModeProvider>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', right: spacing.md, alignItems: 'flex-end', gap: spacing.sm },
  pill: {
    backgroundColor: 'rgba(31,22,18,0.8)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
});
