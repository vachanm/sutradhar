import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import {
  Badge,
  Card,
  EmptyState,
  Icon,
  SeatsRing,
  Segmented,
  SkeletonEventCard,
  Text,
} from '@/components/ui';
import { AgentHeaderButtons } from '@/features/agent/AgentHeaderButtons';
import { HostButton } from '@/features/artist/HostButton';
import { formatShowTime } from '@/lib/datetime';
import { formatINR } from '@/lib/format';
import { useMyShows } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';
import type { OwnerShow } from '@/lib/types';
import { useNow } from '@/lib/useNow';

type Tab = 'upcoming' | 'drafts' | 'past';

export default function ArtistShows() {
  const { t } = useTranslation();
  const shows = useMyShows();
  const [tab, setTab] = useState<Tab>('upcoming');
  const now = useNow(60_000);
  const end = (s: OwnerShow) => new Date(s.starts_at).getTime() + s.duration_min * 60_000;
  const all = shows.data ?? [];
  const list = {
    upcoming: all.filter((s) => s.status === 'published' && end(s) > now).reverse(),
    drafts: all.filter((s) => s.status === 'draft'),
    past: all.filter(
      (s) =>
        s.status === 'completed' ||
        s.status === 'cancelled' ||
        (s.status === 'published' && end(s) <= now),
    ),
  }[tab];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Text variant="h1" style={{ flex: 1 }}>
            {t('nav.shows')}
          </Text>
          <AgentHeaderButtons
            readAloud={[
              t('read.shows', { count: list.length }),
              ...list.slice(0, 5).map((s) => `${s.title}, ${formatShowTime(s.starts_at, t)}`),
            ].join('. ')}
          />
        </View>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: t('artist.upcoming') },
            { value: 'drafts', label: t('artist.draftsTab') },
            { value: 'past', label: t('tickets.past') },
          ]}
        />
      </View>
      <FlatList
        data={list}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        refreshControl={
          <RefreshControl
            refreshing={shows.isRefetching}
            onRefresh={() => {
              shows.refetch();
            }}
            colors={[colors.vermilion]}
          />
        }
        renderItem={({ item: s, index }) => (
          <FadeInRise index={index}>
            <Card onPress={() => router.push(`/manage/${s.id}`)} accessibilityLabel={s.title}>
              <View style={styles.row}>
                {s.status === 'draft' ? (
                  <View style={styles.draftIcon}>
                    <Icon name="file-document-edit-outline" size={32} color="brass" />
                  </View>
                ) : (
                  <SeatsRing sold={s.seats_sold} total={s.seats_total} size={80} stroke={8} />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="title" numberOfLines={2}>
                    {s.title}
                  </Text>
                  <Text variant="caption" color="body">
                    {formatShowTime(s.starts_at, t)}
                  </Text>
                  <View style={styles.inline}>
                    {s.status === 'draft' && (
                      <Badge kind="neutral" icon="pencil" label={t('artist.draft')} />
                    )}
                    {s.status === 'cancelled' && (
                      <Badge kind="warning" label={t('artist.cancelled')} />
                    )}
                    {s.deal_active && <Badge kind="deal" />}
                    {s.status !== 'draft' && (
                      <Text variant="bodyStrong">{formatINR(s.revenue)}</Text>
                    )}
                  </View>
                </View>
                <Icon name="chevron-right" size={26} color="muted" />
              </View>
            </Card>
          </FadeInRise>
        )}
        ListEmptyComponent={
          shows.isLoading ? (
            <SkeletonEventCard />
          ) : (
            <EmptyState title={t('artist.noShows')} body={t('artist.noShowsBody')} />
          )
        }
      />
      <HostButton />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  head: {
    padding: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  list: { padding: spacing.md, paddingBottom: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
    marginTop: 4,
  },
  draftIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
