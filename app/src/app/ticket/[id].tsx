import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AfterShow } from '@/features/customer/AfterShow';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Celebration } from '@/components/motion';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  TicketCard,
  useToast,
} from '@/components/ui';
import { apiPost } from '@/lib/api';
import { formatCountdown, formatShowTime, formatTime, stampDate } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { addToCalendar, openDirections } from '@/lib/links';
import { useBooking } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';
import { useNow } from '@/lib/useNow';

const DAY = 24 * 3600_000;

export default function TicketScreen() {
  const { t } = useTranslation();
  const { id, celebrate } = useLocalSearchParams<{ id: string; celebrate?: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const booking = useBooking(id);
  const now = useNow();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const b = booking.data;

  if (!b) {
    return (
      <SafeAreaView style={styles.safe}>
        {booking.isError ? (
          <EmptyState title={friendlyError(booking.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={420} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const starts = new Date(b.show.starts_at).getTime();
  const ends = starts + b.show.duration_min * 60_000;
  const upcoming = now < starts;
  const live = now >= starts && now < ends;
  const canCancel = b.status === 'confirmed' && starts - now >= DAY;
  const venue = [b.show.venue_name, b.show.venue_address].filter(Boolean).join(', ');

  const cancel = async () => {
    setCancelling(true);
    try {
      await apiPost(`/bookings/${b.id}/cancel`);
      qc.invalidateQueries({ queryKey: ['booking', b.id] });
      qc.invalidateQueries({ queryKey: ['tickets'] });
      qc.invalidateQueries({ queryKey: ['bookings'] });
      toast.show({ message: t('tickets.cancelled'), icon: 'cash-refund' });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setCancelling(false);
      setConfirmCancel(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="plain"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/tickets'))}
        />
        <Text variant="h2" style={{ flex: 1 }}>
          {t('tickets.title')}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {b.status === 'confirmed' && (
          <View style={styles.countdown}>
            <Icon name={live ? 'play-circle' : 'timer-sand'} size={22} color="vermilion" />
            <Text variant="title">
              {upcoming
                ? t('tickets.startsIn', { time: formatCountdown(starts - now, t) })
                : live
                  ? t('tickets.startedAgo')
                  : formatShowTime(b.show.starts_at, t)}
            </Text>
          </View>
        )}
        {b.status !== 'confirmed' && (
          <Badge
            kind={b.status === 'refunded' ? 'success' : 'neutral'}
            label={b.status === 'refunded' ? t('tickets.refunded') : b.status}
          />
        )}

        {b.ticket && (
          <TicketCard
            title={b.show.title}
            troupe={b.show.troupe_name}
            when={`${formatShowTime(b.show.starts_at, t)} – ${formatTime(new Date(ends).toISOString())}`}
            venue={venue}
            qty={b.ticket.admits}
            serial={b.ticket.serial_no}
            qrValue={b.ticket.qr_token}
            stampDate={stampDate(b.show.starts_at)}
            amount={b.amount}
            testMode={b.payment.test_mode}
          />
        )}
        {b.ticket?.checked_in_at && <Badge kind="success" label={t('tickets.checkedIn')} />}

        {b.guide && (
          <Card>
            <View style={styles.inline}>
              <Icon name="walk" size={22} color="brass" />
              <Text variant="title">{t('tickets.guide')}</Text>
            </View>
            <Text variant="bodyStrong" style={{ marginTop: spacing.xs }}>
              {b.guide.name}
            </Text>
            <Text variant="caption" color="body">
              {`${formatShowTime(b.guide.starts_at, t)} · ${b.guide.hours} h · ${formatINR(b.guide.amount)}`}
            </Text>
            {b.guide.phone && (
              <Text variant="caption" color="body">
                {b.guide.phone}
              </Text>
            )}
          </Card>
        )}

        {b.status === 'confirmed' && (
          <Button
            label={live ? t('story.listenNow') : t('story.listen')}
            icon="headphones"
            showIcon
            size="lg"
            variant={live ? 'primary' : 'outline'}
            fullWidth
            onPress={() => router.push(`/story/${b.show.id}`)}
          />
        )}

        {b.status === 'confirmed' && !upcoming && (
          <AfterShow showId={b.show.id} artistId={b.show.artist_id} troupe={b.show.troupe_name} />
        )}

        {b.status === 'confirmed' && (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('detail.directions')}
              icon="directions"
              fullWidth
              onPress={() => openDirections(b.show.venue_lat, b.show.venue_lng)}
            />
            {upcoming && (
              <Button
                label={t('tickets.addToCalendar')}
                icon="calendar-plus"
                variant="secondary"
                fullWidth
                onPress={() =>
                  addToCalendar({
                    title: b.show.title,
                    startsAt: b.show.starts_at,
                    durationMin: b.show.duration_min,
                    location: venue,
                    details: `${b.show.troupe_name} · ${b.ticket?.serial_no ?? ''}`,
                  })
                }
              />
            )}
            {canCancel ? (
              confirmCancel ? (
                <Card tone="sand" raised={false}>
                  <Text variant="body">{t('tickets.cancelConfirm')}</Text>
                  <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                    <Button
                      label={t('common.yes')}
                      icon="check"
                      fullWidth
                      loading={cancelling}
                      onPress={cancel}
                    />
                    <Button
                      label={t('common.no')}
                      variant="secondary"
                      fullWidth
                      onPress={() => setConfirmCancel(false)}
                    />
                  </View>
                </Card>
              ) : (
                <Button
                  label={t('tickets.cancel')}
                  icon="close-circle-outline"
                  variant="ghost"
                  onPress={() => setConfirmCancel(true)}
                />
              )
            ) : (
              upcoming && (
                <Text variant="caption" color="muted" align="center">
                  {t('tickets.cancelClosed')}
                </Text>
              )
            )}
          </View>
        )}
      </ScrollView>
      <Celebration trigger={celebrate ? 1 : 0} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
