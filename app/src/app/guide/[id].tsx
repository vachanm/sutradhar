import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Celebration } from '@/components/motion';
import {
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useToast,
} from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiPost } from '@/lib/api';
import { formatShowTime, formatTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { LANGUAGES } from '@/lib/languages';
import { useGuide } from '@/lib/queries';
import { colors, shadow, spacing } from '@/lib/theme';
import type { GuideBooking } from '@/lib/types';

const langName = (c: string) => LANGUAGES.find((l) => l.code === c)?.native ?? c;
const hoursOf = (a: string, b: string) =>
  Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000) * 10) / 10;

/** A guide's profile and open slots; book one and pay (TEST MODE). */
export default function GuideProfile() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const g = useGuide(id);
  const [slot, setSlot] = useState<string | null>(null);
  const [pending, setPending] = useState<GuideBooking | null>(null);
  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(0);
  const guide = g.data;

  if (!guide) {
    return (
      <SafeAreaView style={styles.safe}>
        {g.isError ? (
          <EmptyState title={friendlyError(g.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md }}>
            <Skeleton height={240} />
          </View>
        )}
      </SafeAreaView>
    );
  }
  const slots = guide.slots ?? [];
  const chosen = slots.find((s) => s.id === slot);
  const price = chosen
    ? Math.round(guide.rate_hour * hoursOf(chosen.starts_at, chosen.ends_at))
    : 0;

  const book = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      const lang = guide.languages.includes(currentLanguage()) ? currentLanguage() : undefined;
      setPending(
        await apiPost<GuideBooking>('/guide-bookings', {
          guide_id: guide.id,
          slot_id: chosen.id,
          language: lang,
        }),
      );
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await apiPost(`/guide-bookings/${pending.id}/pay/mock`);
      setPending(null);
      setParty((n) => n + 1);
      qc.invalidateQueries({ queryKey: ['guide', id] });
      qc.invalidateQueries({ queryKey: ['guide-bookings'] });
      toast.show({ message: t('guides.booked', { name: guide.name }), icon: 'check-circle' });
      setTimeout(() => router.replace('/tickets'), 900);
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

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
        <Text variant="h2" style={{ flex: 1 }} numberOfLines={1}>
          {guide.name}
        </Text>
        <Badge kind="testMode" style={{ alignSelf: 'center' }} />
      </View>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 120 + insets.bottom }]}>
        <Card>
          <View style={styles.row}>
            <Avatar name={guide.name} size={64} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h1">{guide.name}</Text>
              <Text variant="caption" color="body">
                {guide.areas.join(', ')}
              </Text>
              {guide.verified && <Badge kind="verified" />}
            </View>
          </View>
          {guide.bio ? (
            <Text variant="body" color="body" style={{ marginTop: spacing.md }}>
              {guide.bio}
            </Text>
          ) : null}
          <View style={styles.langs}>
            <Icon name="translate" size={18} color="brass" />
            {guide.languages.map((l) => (
              <Badge key={l} kind="neutral" label={langName(l)} />
            ))}
          </View>
          <View style={styles.rates}>
            <Text variant="h2">{`${formatINR(guide.rate_hour)} ${t('guide.perHour')}`}</Text>
            {guide.rate_day ? (
              <Text
                variant="caption"
                color="muted">{`${formatINR(guide.rate_day)} ${t('guides.perDay')}`}</Text>
            ) : null}
          </View>
        </Card>

        {(guide.meeting_points ?? []).length > 0 && (
          <Card>
            <Text variant="title">{t('guides.meetingPoints')}</Text>
            {(guide.meeting_points ?? []).map((m) => (
              <View key={m.name} style={styles.meet}>
                <Icon name="map-marker" size={18} color="vermilion" />
                <Text variant="body">{m.name}</Text>
              </View>
            ))}
          </Card>
        )}

        <Text variant="h2">{t('booking.pickSlot')}</Text>
        {slots.length === 0 ? (
          <Text variant="body" color="body">
            {t('booking.noGuides')}
          </Text>
        ) : (
          <View style={styles.slots}>
            {slots.map((s) => (
              <Chip
                key={s.id}
                label={`${formatShowTime(s.starts_at, t).split(' · ')[0]} ${formatTime(s.starts_at)} · ${hoursOf(s.starts_at, s.ends_at)} h`}
                selected={slot === s.id}
                onPress={() => setSlot(s.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Text variant="h1">{price ? formatINR(price) : '—'}</Text>
          <Text variant="caption" color="muted">
            {chosen ? `${hoursOf(chosen.starts_at, chosen.ends_at)} h` : t('booking.pickSlot')}
          </Text>
        </View>
        <Button
          label={t('guides.book')}
          size="lg"
          disabled={!chosen}
          loading={busy && !pending}
          onPress={book}
          style={{ minWidth: 150 }}
        />
      </View>

      <BottomSheet visible={!!pending} onClose={() => setPending(null)}>
        <View style={styles.row}>
          <Text variant="h2" style={{ flex: 1 }}>
            {t('payment.testTitle')}
          </Text>
          <Badge kind="testMode" />
        </View>
        <Text variant="body" color="body">
          {t('payment.testBody')}
        </Text>
        <Text variant="number" align="center">
          {formatINR(pending?.amount ?? 0)}
        </Text>
        <Button
          label={t('payment.payNow', { amount: formatINR(pending?.amount ?? 0) })}
          icon="check-bold"
          size="lg"
          fullWidth
          haptics="confirm"
          loading={busy}
          onPress={pay}
        />
      </BottomSheet>
      <Celebration trigger={party} />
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
  },
  scroll: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  langs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
  },
  rates: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  meet: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    ...shadow.bar,
  },
});
