import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  MicButton,
  SeatsRing,
  Skeleton,
  Logo,
  Text,
} from '@/components/ui';
import { AgentHeaderButtons } from '@/features/agent/AgentHeaderButtons';
import { ApprovalCard } from '@/features/agent/ApprovalCard';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { HostButton } from '@/features/artist/HostButton';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { useDashboard } from '@/lib/queries';
import { currentLanguage } from '@/i18n';
import { apiGet } from '@/lib/api';
import type { PendingAction } from '@/lib/types';
import { useQuery } from '@tanstack/react-query';
import { colors, radius, spacing } from '@/lib/theme';

export default function ArtistHome() {
  const { t } = useTranslation();
  const dash = useDashboard();
  const d = dash.data;
  const next = d?.next_show;
  const waiting = useQuery({
    queryKey: ['agent-actions'],
    queryFn: () => apiGet<PendingAction[]>(`/agent/actions?language=${currentLanguage()}`),
    refetchInterval: 30_000,
  });
  const firstName = d?.artist.name?.split(' ')[0] ?? '';
  const readAloud = next
    ? t('read.home', {
        name: firstName,
        title: next.title,
        when: formatShowTime(next.starts_at, t),
        sold: next.seats_sold,
        total: next.seats_total,
        earned: formatINR(d?.week.earned ?? 0),
      })
    : t('read.homeNoShow', { name: firstName });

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
        <View style={styles.helloRow}>
          <Logo kind="mark" height={44} />
          <View style={{ flex: 1 }}>
            <Text variant="h1" numberOfLines={1}>
              {t('artist.hello', { name: firstName })}
            </Text>
            <Text variant="caption" color="muted" numberOfLines={1}>
              {d?.artist.troupe_name ?? ' '}
            </Text>
          </View>
          <NotificationBell size={52} />
          <AgentHeaderButtons readAloud={readAloud} mic={false} />
        </View>

        <Card tone="ink">
          <View style={styles.micRow}>
            <MicButton
              state="idle"
              size={80}
              showLabel={false}
              onPress={() => router.push('/agent?listen=1')}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="h2" color="white">
                {t('agent.talk')}
              </Text>
              <Text variant="caption" color="onDark">
                {t('agent.hint')}
              </Text>
            </View>
          </View>
        </Card>

        {(waiting.data ?? []).length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Text variant="h2">{t('agent.needsYourOk')}</Text>
            {(waiting.data ?? []).map((a) => (
              <ApprovalCard key={a.id} action={a} />
            ))}
          </View>
        )}

        {(d?.new_requests ?? 0) > 0 && (
          <Card onPress={() => router.push('/inbox')} accessibilityLabel={t('inbox.title')}>
            <View style={styles.micRow}>
              <View style={styles.reqIcon}>
                <Icon name="email-alert-outline" size={28} color="white" />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="title">{t('inbox.homeTitle', { count: d?.new_requests ?? 0 })}</Text>
                <Text variant="caption" color="body">
                  {t('inbox.homeBody')}
                </Text>
              </View>
              <Icon name="chevron-right" size={26} color="muted" />
            </View>
          </Card>
        )}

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
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  micRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reqIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
