import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArtFormIcon } from '@/components/motifs';
import { FadeInRise, PressableScale } from '@/components/motion';
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Skeleton,
  Text,
  type BadgeKind,
} from '@/components/ui';
import { formatDay } from '@/features/private/format';
import { apiGet } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { RequestSummary } from '@/lib/types';

function statusOf(r: RequestSummary): { kind: BadgeKind; key: string } {
  if (r.status === 'cancelled') return { kind: 'neutral', key: 'request.status.cancelled' };
  if (r.contract_status === 'artist_signed')
    return { kind: 'warning', key: 'request.status.toSign' };
  if (r.contract_status === 'signed') return { kind: 'success', key: 'request.status.booked' };
  if (r.contract_status === 'completed') return { kind: 'success', key: 'request.status.done' };
  if (r.contract_status === 'draft')
    return { kind: 'neutral', key: 'request.status.artistSigning' };
  if (r.quotes_waiting > 0) return { kind: 'deal', key: 'request.status.quotes' };
  return { kind: 'neutral', key: 'request.status.waiting' };
}

/** An organiser's private booking requests. */
export default function MyRequests() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useQuery({
    queryKey: ['my-requests'],
    queryFn: () => apiGet<RequestSummary[]>('/requests'),
  });

  return (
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
          {t('request.myTitle')}
        </Text>
      </View>
      {list.isLoading ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton height={110} />
          <Skeleton height={110} />
        </View>
      ) : (
        <FlatList
          data={list.data ?? []}
          keyExtractor={(r) => r.id}
          contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching}
              onRefresh={() => {
                list.refetch();
              }}
              colors={[colors.vermilion]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="party-popper"
              title={t('request.emptyTitle')}
              body={t('request.emptyBody')}
            />
          }
          renderItem={({ item: r, index }) => {
            const st = statusOf(r);
            return (
              <FadeInRise index={Math.min(index, 6)}>
                <PressableScale
                  onPress={() => router.push(`/my-requests/${r.id}`)}
                  scaleTo={0.98}
                  style={styles.card}
                  accessibilityRole="button">
                  <View style={styles.disc}>
                    <ArtFormIcon slug={r.art_form_icon ?? 'theatre'} size={24} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="title" numberOfLines={1}>
                      {r.organisation ?? r.event_type}
                    </Text>
                    <Text variant="caption" color="body" numberOfLines={1}>
                      {`${r.event_type} · ${formatDay(r.event_date, t)}`}
                    </Text>
                    <View style={styles.foot}>
                      <Text variant="bodyStrong">{formatINR(r.budget ?? 0)}</Text>
                      <Badge kind={st.kind} label={t(st.key)} />
                    </View>
                  </View>
                </PressableScale>
              </FadeInRise>
            );
          }}
        />
      )}
      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Button
          label={t('request.new')}
          size="lg"
          fullWidth
          icon="plus"
          showIcon
          onPress={() => router.push('/request/new')}
        />
      </View>
    </SafeAreaView>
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
  list: { padding: spacing.md, gap: spacing.md, flexGrow: 1 },
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    ...shadow.card,
  },
  disc: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    ...shadow.bar,
  },
});
