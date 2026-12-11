import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KolamPattern } from '@/components/motifs';
import { FadeInRise } from '@/components/motion';
import { Badge, Button, Card, EmptyState, Icon, SeatsRing, Skeleton, Text } from '@/components/ui';
import { HostButton } from '@/features/artist/HostButton';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { useDashboard } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';

export default function ArtistHome() {
  const { t } = useTranslation();
  const dash = useDashboard();
  const d = dash.data;
  const next = d?.next_show;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={dash.isRefetching}
            onRefresh={() => {
              dash.refetch();
            }}
            colors={[colors.vermilion]}
          />
        }>
        <View style={styles.hello}>
          <KolamPattern color={colors.turmeric} opacity={0.12} size={30} />
          <Text variant="caption" color="onDark">
            {d?.artist.troupe_name ?? ' '}
          </Text>
          <Text variant="h1" color="paper">
            {t('artist.hello', { name: d?.artist.name?.split(' ')[0] ?? '' })}
          </Text>
        </View>

        {dash.isLoading ? (
          <Skeleton height={260} radius={radius.md} />
        ) : dash.isError ? (
          <EmptyState
            title={friendlyError(dash.error, t)}
            body=" "
            action={{ label: t('common.retry'), icon: 'refresh', onPress: () => dash.refetch() }}
          />
        ) : next ? (
          <FadeInRise>
            <Card>
              <Text variant="eyebrow" color="vermilion">
                {t('artist.nextShow')}
              </Text>
              <Text variant="h2" style={{ marginTop: 2 }}>
                {next.title}
              </Text>
              <Text variant="body" color="body">
                {`${formatShowTime(next.starts_at, t)} · ${next.venue.name}`}
              </Text>
              <View style={styles.ringRow}>
                <SeatsRing sold={next.seats_sold} total={next.seats_total} size={140} />
                <View style={{ flex: 1, gap: spacing.sm }}>
                  <View>
                    <Text variant="caption" color="muted">
                      {t('artist.ticketMoney')}
                    </Text>
                    <Text variant="number">{formatINR(next.revenue)}</Text>
                  </View>
                  <View style={styles.inline}>
                    <Icon name="account-check" size={22} color="success" />
                    <Text variant="bodyStrong">
                      {t('artist.checkedIn', { count: next.checked_in })}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                <Button
                  label={t('artist.scanTickets')}
                  icon="qrcode-scan"
                  size="lg"
                  fullWidth
                  onPress={() => router.push(`/scan/${next.id}`)}
                />
                <Button
                  label={t('artist.openShow')}
                  icon="arrow-right"
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onPress={() => router.push(`/manage/${next.id}`)}
                />
              </View>
            </Card>
          </FadeInRise>
        ) : (
          <Card>
            <EmptyState title={t('artist.noShows')} body={t('artist.noShowsBody')} />
          </Card>
        )}

        {d && (
          <FadeInRise index={1}>
            <Card
              onPress={() => router.push('/earnings')}
              accessibilityLabel={t('artist.thisWeek')}>
              <Text variant="eyebrow" color="vermilion">
                {t('artist.thisWeek')}
              </Text>
              <Text variant="number">{formatINR(d.week.earned)}</Text>
              <View style={[styles.inline, { flexWrap: 'wrap' }]}>
                <Badge
                  kind="neutral"
                  icon="ticket-outline"
                  label={t('artist.ticketsSold', { count: d.week.tickets })}
                />
                <Badge
                  kind="neutral"
                  icon="calendar"
                  label={t('artist.showsAhead', { count: d.week.upcoming })}
                />
              </View>
            </Card>
          </FadeInRise>
        )}

        {d && d.drafts > 0 && (
          <FadeInRise index={2}>
            <Card
              onPress={() => router.push('/shows')}
              accessibilityLabel={t('artist.drafts', { count: d.drafts })}>
              <View style={styles.inline}>
                <Icon name="file-document-edit-outline" size={28} color="brass" />
                <Text variant="title" style={{ flex: 1 }}>
                  {t('artist.drafts', { count: d.drafts })}
                </Text>
                <Icon name="chevron-right" size={26} color="muted" />
              </View>
            </Card>
          </FadeInRise>
        )}
      </ScrollView>
      <HostButton />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  hello: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    overflow: 'hidden',
    gap: 2,
  },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
