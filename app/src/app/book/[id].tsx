import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/motion';
import {
  ArtFormPlaceholder,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  OpenSplitBar,
  PriceBreakdown,
  QtyStepper,
  Skeleton,
  Text,
  type PriceRow,
} from '@/components/ui';
import { apiPost } from '@/lib/api';
import { formatShowTime, formatTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { mediaSource } from '@/lib/media';
import { useReferral } from '@/lib/referral';
import { payWithMock, payWithRazorpay } from '@/lib/payments';
import { useGuide, useGuides, useShow } from '@/lib/queries';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { Booking } from '@/lib/types';

const langName = (c: string) => LANGUAGES.find((l) => l.code === c)?.native ?? c;
const hoursOf = (a: string, b: string) =>
  Math.max(1, Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000) * 2) / 2);

type Stage = 'form' | 'paying' | 'failed';

export default function Book() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const show = useShow(id);
  const s = show.data;

  const [qty, setQty] = useState(2);
  const [withGuide, setWithGuide] = useState(false);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const scanned = useReferral((x) => x.ref);
  const [referral, setReferral] = useState(scanned?.code ?? '');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [stage, setStage] = useState<Stage>('form');
  const [error, setError] = useState<string | null>(null);
  const [mockOpen, setMockOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const guides = useGuides({ lat: s?.venue.lat ?? 0, lng: s?.venue.lng ?? 0, radius_km: 40 });
  const guide = useGuide(guideId ?? undefined);
  const slot = guide.data?.slots?.find((x) => x.id === slotId);
  const guideCost =
    guide.data && slot
      ? Math.round(guide.data.rate_hour * hoursOf(slot.starts_at, slot.ends_at))
      : 0;

  if (!s) {
    return (
      <SafeAreaView style={styles.safe}>
        {show.isError ? (
          <EmptyState title={friendlyError(show.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={80} />
            <Skeleton height={160} />
          </View>
        )}
      </SafeAreaView>
    );
  }

  const maxQty = Math.max(1, Math.min(10, s.seats_left));
  const rows: PriceRow[] = [
    {
      label: t('booking.tickets', { count: qty }),
      amount: qty * s.effective_price,
      hint: s.deal_active ? t('booking.dealApplied') : undefined,
    },
  ];
  if (withGuide && guide.data && slot) {
    rows.push({
      label: t('booking.guideLine', {
        name: guide.data.name,
        hours: hoursOf(slot.starts_at, slot.ends_at),
      }),
      amount: guideCost,
    });
  }
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const ticketsTotal = qty * s.effective_price;

  const finishPaid = (b: Booking) => {
    haptic.confirm();
    qc.invalidateQueries({ queryKey: ['tickets'] });
    qc.invalidateQueries({ queryKey: ['bookings'] });
    qc.invalidateQueries({ queryKey: ['shows'] });
    router.replace(`/ticket/${b.id}?celebrate=1`);
  };

  /** Create (or reuse) the seat hold, then pay. */
  const pay = async () => {
    setError(null);
    setBusy(true);
    try {
      let b = booking;
      if (!b || b.status !== 'pending') {
        b = await apiPost<Booking>('/bookings', {
          show_id: s.id,
          qty,
          referral_code: referral.trim() || undefined,
          guide:
            withGuide && guideId && slotId
              ? { guide_id: guideId, slot_id: slotId, language: undefined }
              : undefined,
        });
        setBooking(b);
      }
      setStage('paying');
      const result = await payWithRazorpay(b.id);
      if (result === 'paid') return finishPaid({ ...b, status: 'confirmed' });
      if (result === 'unavailable') {
        setStage('form');
        setMockOpen(true);
        return;
      }
      setStage('failed');
    } catch (e) {
      setStage('form');
      setError(friendlyError(e, t));
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  const payMock = async () => {
    if (!booking) return;
    setBusy(true);
    try {
      finishPaid(await payWithMock(booking.id));
    } catch (e) {
      setError(friendlyError(e, t));
      setMockOpen(false);
    } finally {
      setBusy(false);
    }
  };

  // Changing the order after a hold was made → drop the old hold.
  const changed = () => {
    if (booking?.status === 'pending') apiPost(`/bookings/${booking.id}/cancel`).catch(() => {});
    setBooking(null);
    setStage('form');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="plain"
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <Text variant="h2" style={{ flex: 1 }}>
          {t('booking.title')}
        </Text>
        <Badge kind="testMode" style={{ alignSelf: 'center' }} />
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 140 + insets.bottom }]}>
        <Card>
          <View style={styles.summary}>
            {mediaSource(s.media[0]) ? (
              <Image
                source={mediaSource(s.media[0])}
                style={styles.summaryThumb}
                contentFit="cover"
              />
            ) : (
              <ArtFormPlaceholder
                artForm={s.art_form}
                iconSlug={s.art_form_icon}
                style={styles.summaryThumb}
              />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="eyebrow" color="vermilion">
                {s.art_form_name}
              </Text>
              <Text variant="title" numberOfLines={2}>
                {s.title}
              </Text>
              <Text variant="caption" color="body" numberOfLines={2}>
                {`${formatShowTime(s.starts_at, t)} · ${s.venue.name}`}
              </Text>
            </View>
          </View>
        </Card>

        <Card>
          <View style={styles.qtyRow}>
            <View style={{ flex: 1 }}>
              <Text variant="title">{t('booking.seats')}</Text>
              <Text variant="caption" color="body">
                {t('show.seatsLeft', { count: s.seats_left })}
              </Text>
            </View>
            <QtyStepper
              value={Math.min(qty, maxQty)}
              max={maxQty}
              label={t('booking.seats')}
              onChange={(v) => {
                setQty(v);
                changed();
              }}
            />
          </View>
        </Card>

        <PressableScale
          onPress={() => {
            haptic.tap();
            setWithGuide((v) => !v);
            changed();
          }}
          accessibilityRole="switch"
          accessibilityState={{ checked: withGuide }}
          style={[styles.guideToggle, withGuide && styles.guideToggleOn]}>
          <View style={styles.guideIcon}>
            <Icon name="walk" size={22} color="vermilion" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="title">{t('booking.addGuide')}</Text>
            <Text variant="caption" color="body">
              {t('booking.addGuideBody')}
            </Text>
          </View>
          <View style={[styles.switch, withGuide && styles.switchOn]}>
            <View style={[styles.knob, withGuide && styles.knobOn]} />
          </View>
        </PressableScale>

        {withGuide && (
          <Card>
            <Text variant="title">{t('booking.pickGuide')}</Text>
            {(guides.data ?? []).length === 0 && !guides.isLoading && (
              <Text variant="body" color="body">
                {t('booking.noGuides')}
              </Text>
            )}
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              {(guides.data ?? []).map((g) => {
                const on = g.id === guideId;
                return (
                  <PressableScale
                    key={g.id}
                    onPress={() => {
                      haptic.tap();
                      setGuideId(g.id);
                      setSlotId(null);
                      changed();
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.guideRow, on && styles.guideRowOn]}>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong">{g.name}</Text>
                      <Text variant="caption" color="body" numberOfLines={1}>
                        {g.languages.map(langName).join(' · ')}
                      </Text>
                    </View>
                    <Text variant="bodyStrong">{`${formatINR(g.rate_hour)} ${t('guide.perHour')}`}</Text>
                  </PressableScale>
                );
              })}
            </View>
            {guideId && (
              <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                <Text variant="title">{t('booking.pickSlot')}</Text>
                <View style={styles.wrap}>
                  {(guide.data?.slots ?? []).slice(0, 9).map((sl) => (
                    <Chip
                      key={sl.id}
                      label={`${formatShowTime(sl.starts_at, t).split(' · ')[0]} ${formatTime(sl.starts_at)} · ${hoursOf(sl.starts_at, sl.ends_at)} h`}
                      selected={slotId === sl.id}
                      onPress={() => {
                        setSlotId(sl.id);
                        changed();
                      }}
                    />
                  ))}
                </View>
              </View>
            )}
          </Card>
        )}

        <Card>
          <View style={styles.refHead}>
            <Text variant="title" style={{ flex: 1 }}>
              {t('booking.referral')}
            </Text>
            <Button
              label={t('referral.scan')}
              icon="qrcode-scan"
              showIcon
              variant="secondary"
              size="sm"
              onPress={() => router.push('/scan-referral')}
            />
          </View>
          {scanned && referral === scanned.code && (
            <View style={styles.refBy}>
              <Icon name="account-check" size={18} color="success" />
              <Text variant="label" color="success">
                {t('referral.by', { name: scanned.name })}
              </Text>
            </View>
          )}
          <TextInput
            value={referral}
            onChangeText={(v) => {
              setReferral(v.toUpperCase());
              changed();
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="SURESH-TAXI"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={t('booking.referral')}
          />
          <Text variant="caption" color="muted">
            {t('booking.referralHint')}
          </Text>
        </Card>

        <Card>
          <PriceBreakdown rows={rows} testMode />
        </Card>

        <Card tone="sand" raised={false}>
          <OpenSplitBar
            segments={[
              {
                label: t('price.artists'),
                amount: Math.round((ticketsTotal * s.split.artist_percent) / 100),
              },
              {
                label: t('price.villageFund'),
                amount: Math.round((ticketsTotal * s.split.village_percent) / 100),
              },
              {
                label: t('price.platform'),
                amount:
                  ticketsTotal -
                  Math.round((ticketsTotal * s.split.artist_percent) / 100) -
                  Math.round((ticketsTotal * s.split.village_percent) / 100),
              },
            ]}
          />
        </Card>

        {error && (
          <View style={styles.error} accessibilityRole="alert">
            <Icon name="alert-circle" size={20} color="error" />
            <Text variant="body" color="error" style={{ flex: 1 }}>
              {error}
            </Text>
          </View>
        )}
        {stage === 'failed' && (
          <Card tone="sand" raised={false}>
            <Text variant="body">{t('booking.paymentFailed')}</Text>
            <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
              <Button label={t('common.retry')} icon="refresh" fullWidth onPress={pay} />
              <Button
                label={t('booking.useTestPayment')}
                icon="flask-outline"
                variant="secondary"
                fullWidth
                onPress={() => setMockOpen(true)}
              />
            </View>
          </Card>
        )}
        <Text variant="caption" color="muted" align="center">
          {t('booking.holdNote')}
        </Text>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Text variant="h1">{formatINR(total)}</Text>
          <Text variant="caption" color="muted">
            {`${t('price.total')} · ${t('ticket.admit', { count: Math.min(qty, maxQty) })}`}
          </Text>
        </View>
        <Button
          label={
            stage === 'paying'
              ? t('booking.paying')
              : t('booking.pay', { amount: formatINR(total) })
          }
          icon="lock-outline"
          showIcon
          size="lg"
          loading={busy && !mockOpen}
          disabled={(withGuide && !slotId) || s.seats_left === 0}
          onPress={pay}
        />
      </View>

      <BottomSheet visible={mockOpen} onClose={() => setMockOpen(false)}>
        <View style={styles.mockHead}>
          <Text variant="h2">{t('payment.testTitle')}</Text>
          <Badge kind="testMode" />
        </View>
        <Text variant="body" color="body">
          {t('payment.testBody')}
        </Text>
        <View style={styles.upi}>
          <Icon name="cellphone-check" size={24} color="success" />
          <Text variant="bodyStrong">UPI · success@sutradhar</Text>
        </View>
        <Text variant="number" align="center">
          {formatINR(booking?.amount ?? total)}
        </Text>
        <Button
          label={t('payment.payNow', { amount: formatINR(booking?.amount ?? total) })}
          icon="check-bold"
          size="lg"
          fullWidth
          haptics="confirm"
          loading={busy}
          onPress={payMock}
        />
      </BottomSheet>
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
  summary: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  refHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  refBy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  summaryThumb: { width: 72, height: 90, borderRadius: radius.md, overflow: 'hidden' },
  guideIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.vermilionTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switch: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.hairline,
    padding: 3,
    justifyContent: 'center',
  },
  switchOn: { backgroundColor: colors.vermilion },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white },
  knobOn: { alignSelf: 'flex-end' },
  scroll: { padding: spacing.md, gap: spacing.md },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  guideToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    minHeight: 72,
    ...shadow.card,
  },
  guideToggleOn: {},
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + 4,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    minHeight: 56,
  },
  guideRowOn: { borderColor: colors.ink, backgroundColor: colors.paper },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  input: {
    minHeight: 52,
    marginVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
    color: colors.ink,
    fontFamily: 'DMSans_500Medium',
    fontSize: 16,
    letterSpacing: 1,
  },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    ...shadow.bar,
  },
  mockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  upi: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.successTint,
  },
});
