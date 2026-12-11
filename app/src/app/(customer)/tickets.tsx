import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import { Card, EmptyState, Icon, SectionHeader, SkeletonEventCard, Text } from '@/components/ui';
import { formatCountdown, formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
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
        <Card onPress={() => router.push(`/ticket/${b.id}`)} accessibilityLabel={b.show.title}>
          <View style={styles.row}>
            <View style={[styles.qr, isPast && { opacity: 0.5 }]}>
              <Icon name="qrcode" size={34} color="ink" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="title" numberOfLines={1}>
                {b.show.title}
              </Text>
              <Text variant="caption" color="body" numberOfLines={1}>
                {`${formatShowTime(b.show.starts_at, t)} · ${t('ticket.admit', { count: b.qty })}`}
              </Text>
              {!isPast && starts > now && (
                <Text variant="label" color="vermilion">
                  {t('tickets.startsIn', { time: formatCountdown(starts - now, t) })}
                </Text>
              )}
              {b.ticket?.checked_in_at && (
                <Text variant="label" color="success">
                  {`✓ ${t('tickets.checkedIn')}`}
                </Text>
              )}
            </View>
            <Icon name="chevron-right" size={24} color="muted" />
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
        <SectionHeader eyebrow={t('nav.tickets')} title={t('tickets.title')} />
        {tickets.isLoading ? (
          <SkeletonEventCard />
        ) : tickets.isError ? (
          <EmptyState title={friendlyError(tickets.error, t)} body=" " />
        ) : all.length === 0 ? (
          <EmptyState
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
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  qr: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
