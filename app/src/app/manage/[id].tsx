import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Celebration } from '@/components/motion';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  ConfirmActionCard,
  EmptyState,
  Icon,
  SeatsRing,
  Skeleton,
  Text,
  useToast,
  type IconName,
} from '@/components/ui';
import { AgentDock } from '@/features/agent/AgentDock';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { apiPost } from '@/lib/api';
import { formatShowTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useManagedShow } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';
import { useNow } from '@/lib/useNow';

export default function ManageShow() {
  const { t } = useTranslation();
  const { id, published, agent } = useLocalSearchParams<{
    id: string;
    published?: string;
    agent?: string;
  }>();
  const [dock, setDock] = useState(agent === '1');
  const qc = useQueryClient();
  const toast = useToast();
  const show = useManagedShow(id);
  const s = show.data;
  const [sheet, setSheet] = useState<'publish' | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(published ? 1 : 0);
  const now = useNow(60_000);

  if (!s) {
    return (
      <ArtistScreen title={t('manage.title')}>
        {show.isError ? (
          <EmptyState title={friendlyError(show.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={240} />
          </View>
        )}
      </ArtistScreen>
    );
  }

  const isDraft = s.status === 'draft';
  const ended = new Date(s.starts_at).getTime() + s.duration_min * 60_000 < now;
  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['managed-show', id] });
    qc.invalidateQueries({ queryKey: ['my-shows'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['shows'] });
  };

  const act = async (what: 'publish' | 'cancel') => {
    setBusy(true);
    try {
      await apiPost(`/shows/${s.id}/${what}`);
      haptic.confirm();
      setSheet(null);
      refreshAll();
      if (what === 'publish') {
        setCelebrate((n) => n + 1);
        toast.show({
          message: t('undo.published'),
          icon: 'check-circle',
          onUndo: async () => {
            await apiPost(`/shows/${s.id}/unpublish`).catch(() => {});
            refreshAll();
            toast.show({ message: t('undo.undone'), icon: 'undo-variant' });
          },
        });
      } else {
        toast.show({ message: t('manage.cancelledToast'), icon: 'cash-refund' });
      }
    } catch (e) {
      setSheet(null);
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const confirmed = s.bookings.filter((b) => b.status === 'confirmed');
  const readAloud = t('read.manage', {
    title: s.title,
    when: formatShowTime(s.starts_at, t),
    sold: s.seats_sold,
    total: s.seats_total,
    money: formatINR(s.revenue),
    checkedIn: s.checked_in,
  });
  return (
    <ArtistScreen title={t('manage.title')} readAloud={readAloud} onMic={() => setDock(true)}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <Text variant="eyebrow" color="vermilion">
            {s.art_form_name}
          </Text>
          <Text variant="h1">{s.title}</Text>
          <Text variant="body" color="body">
            {`${formatShowTime(s.starts_at, t)} · ${s.venue.name}`}
          </Text>
          <View style={styles.badges}>
            {isDraft && <Badge kind="neutral" icon="pencil" label={t('artist.draft')} />}
            {s.status === 'published' && (
              <Badge kind="success" icon="earth" label={t('manage.live')} />
            )}
            {s.status === 'cancelled' && <Badge kind="warning" label={t('artist.cancelled')} />}
            {s.deal_active && <Badge kind="deal" />}
            <Badge kind="neutral" icon="ticket-outline" label={formatINR(s.effective_price)} />
          </View>
        </Card>

        <Card>
          <View style={{ gap: spacing.md }}>
            <Stat
              icon="calendar-clock"
              label={t('detail.when')}
              value={formatShowTime(s.starts_at, t)}
            />
            <Stat icon="map-marker-outline" label={t('detail.venue')} value={s.venue.name} />
            <Stat icon="seat-outline" label={t('booking.seats')} value={String(s.seats_total)} />
            <Stat icon="ticket-outline" label={t('host.ticketPrice')} value={formatINR(s.price)} />
            <Stat
              icon="timer-outline"
              label={t('host.duration')}
              value={t('show.minutes', { count: s.duration_min })}
            />
          </View>
          {s.description ? (
            <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
              <Text variant="caption" color="muted">
                {t('detail.about')}
              </Text>
              <Text variant="body" color="body">
                {s.description}
              </Text>
            </View>
          ) : null}
        </Card>

        {isDraft ? (
          <View style={{ gap: spacing.sm }}>
            <Button
              label={t('host.publish')}
              icon="send"
              size="lg"
              fullWidth
              onPress={() => setSheet('publish')}
            />
            <Button
              label={t('manage.edit')}
              icon="pencil"
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => router.push(`/host?id=${s.id}`)}
            />
          </View>
        ) : (
          <>
            <Card>
              <View style={styles.ringRow}>
                <SeatsRing sold={s.seats_sold} total={s.seats_total} size={150} />
                <View style={{ flex: 1, gap: spacing.md }}>
                  <Stat icon="cash" label={t('artist.ticketMoney')} value={formatINR(s.revenue)} />
                  <Stat
                    icon="account-check"
                    label={t('manage.checkedIn')}
                    value={`${s.checked_in} / ${confirmed.length}`}
                  />
                  <Stat
                    icon="seat-outline"
                    label={t('manage.seatsLeft')}
                    value={String(s.seats_left)}
                  />
                </View>
              </View>
            </Card>
            {s.status === 'published' && (
              <View style={{ gap: spacing.sm }}>
                <Button
                  label={t('artist.scanTickets')}
                  icon="qrcode-scan"
                  size="lg"
                  fullWidth
                  onPress={() => router.push(`/scan/${s.id}`)}
                />
                <Button
                  label={t('manage.preview')}
                  icon="eye-outline"
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onPress={() => router.push(`/show/${s.id}`)}
                />
              </View>
            )}
          </>
        )}

        {confirmed.length > 0 && (
          <>
            <Text variant="eyebrow" color="vermilion">
              {t('manage.bookings', { count: confirmed.length })}
            </Text>
            <Card padded={false}>
              {s.bookings.map((b) => (
                <View key={b.id} style={styles.booking}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{b.name ?? '—'}</Text>
                    <Text variant="caption" color="body">
                      {`${t('ticket.admit', { count: b.qty })} · ${b.serial_no ?? ''}`}
                    </Text>
                  </View>
                  {b.status === 'refunded' ? (
                    <Badge kind="warning" label={t('tickets.refunded')} />
                  ) : b.checked_in_at ? (
                    <Badge kind="success" label={t('tickets.checkedIn')} />
                  ) : (
                    <Text variant="bodyStrong">{formatINR(b.amount)}</Text>
                  )}
                </View>
              ))}
            </Card>
          </>
        )}

        {s.status === 'published' && !ended && (
          <Button
            label={t('manage.cancelShow')}
            icon="close-circle-outline"
            variant="ghost"
            onPress={() => setSheet('cancel')}
            style={{ alignSelf: 'center' }}
          />
        )}
      </ScrollView>

      {dock && (
        <AgentDock
          showId={s.id}
          onClose={() => setDock(false)}
          onExecuted={(a) => {
            refreshAll();
            if (a.tool === 'publish_show') setCelebrate((n) => n + 1);
          }}
        />
      )}

      <BottomSheet visible={!!sheet} onClose={() => setSheet(null)}>
        {sheet === 'publish' && (
          <ConfirmActionCard
            title={t('host.publishTitle')}
            summary={s.title}
            rows={[
              {
                label: t('detail.when'),
                value: formatShowTime(s.starts_at, t),
                icon: 'calendar-clock',
              },
              { label: t('detail.venue'), value: s.venue.name, icon: 'map-marker-outline' },
              { label: t('booking.seats'), value: String(s.seats_total), icon: 'seat-outline' },
              { label: t('host.ticketPrice'), value: formatINR(s.price), icon: 'ticket-outline' },
            ]}
            busy={busy}
            onYes={() => act('publish')}
            onNo={() => setSheet(null)}
          />
        )}
        {sheet === 'cancel' && (
          <ConfirmActionCard
            title={t('manage.cancelTitle')}
            summary={t('manage.cancelBody', { count: confirmed.length })}
            amount={confirmed.reduce((a, b) => a + b.amount, 0)}
            busy={busy}
            onYes={() => act('cancel')}
            onNo={() => setSheet(null)}
          />
        )}
      </BottomSheet>
      <Celebration trigger={celebrate} />
    </ArtistScreen>
  );
}

function Stat({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={24} color="brass" />
      <View>
        <Text variant="caption" color="muted">
          {label}
        </Text>
        <Text variant="h2">{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  stat: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  booking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    minHeight: 64,
  },
});
