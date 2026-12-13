import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import {
  ArtFormPlaceholder,
  Card,
  EmptyState,
  Icon,
  SkeletonEventCard,
  Text,
} from '@/components/ui';
import { formatCountdown, formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { mediaSource } from '@/lib/media';
import { useTickets } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';
import type { Booking } from '@/lib/types';
import { useNow } from '@/lib/useNow';

export default function Tickets() {
  const { t } = useTranslation();
  const tickets = useTickets();
  const now = useNow();
  const all = tickets.data ?? [];
  const ends = (b: Booking) => new Date(b.show.starts_at).getTime() + b.show.duration_min * 60_000;
  const upcoming = all.filter((b) => ends(b) > now);
  const past = all.filter((b) => ends(b) <= now);

  const row = (b: Booking, i: number, isPast = false) => {
    const starts = new Date(b.show.starts_at).getTime();
    return (
      <FadeInRise key={b.id} index={i}>
        <Card
          onPress={() => router.push(`/ticket/${b.id}`)}
          accessibilityLabel={b.show.title}
          padded={false}>
          <View style={[styles.row, isPast && { opacity: 0.6 }]}>
            <View style={styles.thumb}>
              {mediaSource(b.show.media[0]) ? (
                <Image
                  source={mediaSource(b.show.media[0])}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <ArtFormPlaceholder artForm={b.show.art_form} style={StyleSheet.absoluteFill} />
              )}
            </View>
            <View style={styles.body}>
              <Text variant="title" numberOfLines={2}>
                {b.show.title}
              </Text>
              <Text variant="caption" color="body" numberOfLines={1}>
                {formatShowTime(b.show.starts_at, t)}
              </Text>
              <Text variant="caption" color="muted" numberOfLines={1}>
                {b.show.venue_name}
              </Text>
              <View style={styles.foot}>
                <View style={styles.admit}>
                  <Icon name="ticket-confirmation-outline" size={14} color="ink" />
                  <Text variant="label" weight="bold">
                    {t('ticket.admit', { count: b.qty })}
                  </Text>
                </View>
                {b.ticket?.checked_in_at ? (
                  <Text variant="label" weight="bold" color="success">
                    {`✓ ${t('tickets.checkedIn')}`}
                  </Text>
                ) : !isPast && starts > now ? (
                  <Text variant="label" weight="bold" color="vermilion" numberOfLines={1}>
                    {t('tickets.startsIn', { time: formatCountdown(starts - now, t) })}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={styles.stub}>
              <View style={[styles.notch, { top: -9 }]} />
              <Icon name="qrcode" size={26} color="ink" />
              <View style={[styles.notch, { bottom: -9 }]} />
            </View>
          </View>
        </Card>
      </FadeInRise>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={tickets.isRefetching}
            onRefresh={() => {
              tickets.refetch();
            }}
            colors={[colors.vermilion]}
          />
        }>
        <Text variant="display">{t('tickets.title')}</Text>
        {tickets.isLoading ? (
          <SkeletonEventCard />
        ) : tickets.isError ? (
          <EmptyState title={friendlyError(tickets.error, t)} body=" " />
        ) : all.length === 0 ? (
          <EmptyState
            icon="ticket-confirmation-outline"
            title={t('tickets.empty')}
            body={t('tickets.emptyBody')}
            action={{
              label: t('tickets.findShows'),
              icon: 'compass',
              onPress: () => router.push('/explore'),
            }}
          />
        ) : (
          <>
            {upcoming.map((b, i) => row(b, i))}
            {past.length > 0 && (
              <>
                <Text variant="eyebrow" color="muted" style={{ marginTop: spacing.md }}>
                  {t('tickets.past')}
                </Text>
                {past.map((b, i) => row(b, i, true))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  thumb: { width: 88, minHeight: 120, backgroundColor: colors.sand, overflow: 'hidden' },
  body: { flex: 1, padding: spacing.sm + 4, gap: 2, justifyContent: 'center' },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  admit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xs,
    backgroundColor: colors.sand,
  },
  stub: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1.5,
    borderLeftColor: colors.hairline,
    borderStyle: 'dashed',
  },
  notch: {
    position: 'absolute',
    left: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.paper,
  },
});
