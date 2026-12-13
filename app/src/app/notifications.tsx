import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise, PressableScale } from '@/components/motion';
import {
  EmptyState,
  Icon,
  IconButton,
  ReadAloudButton,
  Skeleton,
  Text,
  type IconName,
} from '@/components/ui';
import { sendOrQueue } from '@/lib/outbox';
import type { LanguageCode } from '@/lib/languages';
import { useMode } from '@/lib/mode';
import { openNotification, useInbox, type AppNotification } from '@/lib/notifications';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';
import { UIModeProvider } from '@/lib/ui-mode';
import { useNow } from '@/lib/useNow';
import { useSpeaker } from '@/lib/voice';

const KIND: Record<AppNotification['kind'], { icon: IconName; tint: string; fg: ColorToken }> = {
  agent: { icon: 'account-voice', tint: colors.vermilionTint, fg: 'vermilion' },
  deal: { icon: 'lightning-bolt', tint: colors.vermilionTint, fg: 'vermilion' },
  booking: { icon: 'ticket-confirmation-outline', tint: colors.successTint, fg: 'success' },
  reminder: { icon: 'clock-outline', tint: colors.turmericTint, fg: 'brassDark' },
  payment: { icon: 'cash-clock', tint: colors.turmericTint, fg: 'brassDark' },
  summary: { icon: 'chart-box-outline', tint: colors.sand, fg: 'ink' },
  cancel: { icon: 'calendar-remove-outline', tint: colors.errorTint, fg: 'error' },
  info: { icon: 'information-outline', tint: colors.sand, fg: 'ink' },
  tip: { icon: 'hand-heart', tint: colors.successTint, fg: 'success' },
  review: { icon: 'star', tint: colors.turmericTint, fg: 'brassDark' },
};

/** Inbox for both sides. Every alert can be played aloud in the reader's language. */
export default function NotificationsScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const mode = useMode((s) => s.mode);
  const inbox = useInbox();
  const now = useNow(60_000);
  const items = inbox.data?.items ?? [];
  const unread = inbox.data?.unread ?? 0;

  // Opening the inbox marks everything read (after a moment, so the dots are seen).
  useEffect(() => {
    if (!unread) return;
    const id = setTimeout(() => {
      sendOrQueue('/notifications/read', 'POST', {})
        .then(() => qc.invalidateQueries({ queryKey: ['notifications'] }))
        .catch(() => {});
    }, 2500);
    return () => clearTimeout(id);
  }, [unread, qc]);

  const ago = (iso: string) => {
    const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
    if (min < 1) return t('notify.justNow');
    if (min < 60) return t('notify.minAgo', { count: min });
    if (min < 24 * 60) return t('notify.hAgo', { count: Math.round(min / 60) });
    return t('notify.dAgo', { count: Math.round(min / 1440) });
  };

  return (
    <UIModeProvider mode={mode === 'artist' ? 'artist' : 'customer'}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
          <IconButton
            icon="arrow-left"
            variant="plain"
            size={44}
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
          />
          <Text variant="h2" style={{ flex: 1 }}>
            {t('notify.title')}
          </Text>
        </View>
        {inbox.isLoading ? (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={84} />
            <Skeleton height={84} />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(n) => n.id}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl
                refreshing={inbox.isRefetching}
                onRefresh={() => {
                  inbox.refetch();
                }}
                colors={[colors.vermilion]}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="bell-outline"
                title={t('notify.empty')}
                body={t('notify.emptyBody')}
              />
            }
            renderItem={({ item, index }) => (
              <FadeInRise index={Math.min(index, 8)}>
                <Row n={item} ago={ago(item.created_at)} />
              </FadeInRise>
            )}
          />
        )}
      </SafeAreaView>
    </UIModeProvider>
  );
}

function Row({ n, ago }: { n: AppNotification; ago: string }) {
  const speaker = useSpeaker();
  const k = KIND[n.kind] ?? KIND.info;
  return (
    <PressableScale
      onPress={() => openNotification(n)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${n.title}. ${n.body ?? ''}`}
      style={[styles.row, !n.read_at && styles.unread]}>
      <View style={[styles.icon, { backgroundColor: k.tint }]}>
        <Icon name={k.icon} size={22} color={k.fg} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.titleRow}>
          <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
            {n.title}
          </Text>
          {!n.read_at && <View style={styles.dot} />}
        </View>
        {n.body ? (
          <Text variant="body" color="body">
            {n.body}
          </Text>
        ) : null}
        <Text variant="caption" color="muted">
          {ago}
        </Text>
      </View>
      <ReadAloudButton
        state={speaker.state}
        onPress={() =>
          speaker.toggle(
            `${n.title}. ${n.body ?? ''}`,
            (n.language as LanguageCode | null) ?? undefined,
          )
        }
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  list: { padding: spacing.md, gap: spacing.sm + 4, paddingBottom: spacing.xxl, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  unread: { borderLeftWidth: 3, borderLeftColor: colors.vermilion },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.vermilion },
});
