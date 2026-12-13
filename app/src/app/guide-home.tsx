import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { useDateTimePicker } from '@/features/artist/useDateTimePicker';
import { api, apiGet, apiPost } from '@/lib/api';
import { formatShowTime, formatTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { useSearchPoint } from '@/lib/location';
import { useMode } from '@/lib/mode';
import { colors, radius, spacing } from '@/lib/theme';
import type { GuideHome } from '@/lib/types';

const HOURS = [1, 2, 3, 4];

type Form = {
  rate: string;
  day: string;
  areas: string;
  bio: string;
  langs: string[];
  points: { name: string; lat?: number; lng?: number }[];
};

const formFrom = (h: GuideHome): Form => ({
  rate: String(h.guide.rate_hour),
  day: h.guide.rate_day ? String(h.guide.rate_day) : '',
  areas: h.guide.areas.join(', '),
  bio: h.guide.bio ?? '',
  langs: h.guide.languages,
  points: h.guide.meeting_points,
});

/** Guides (CLAUDE.md §5.2 guide sub-role): bookings, open slots, rates, languages, meeting points. */
export default function GuideHomeScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const at = useSearchPoint();
  const setMode = useMode((s) => s.setMode);
  const picker = useDateTimePicker();
  const home = useQuery({
    queryKey: ['guide-home'],
    queryFn: () => apiGet<GuideHome>('/me/guide'),
  });
  const h = home.data;
  const [day, setDay] = useState<Date | null>(null);
  const [hours, setHours] = useState(2);
  const [form, setForm] = useState<Form | null>(null);
  if (h && !form) setForm(formFrom(h)); // first load: render-time init, not an effect
  const [newPoint, setNewPoint] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      haptic.confirm();
      qc.invalidateQueries({ queryKey: ['guide-home'] });
      if (done) toast.show({ message: done, icon: 'check-circle' });
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  if (!h || !form) {
    return (
      <ArtistScreen title={t('guides.dashboard')} back={false}>
        {home.isError ? (
          <EmptyState title={friendlyError(home.error, t)} body=" " />
        ) : (
          <View style={{ padding: spacing.md, gap: spacing.md }}>
            <Skeleton height={140} />
            <Skeleton height={200} />
          </View>
        )}
      </ArtistScreen>
    );
  }

  const name = h.guide.name?.split(' ')[0] ?? '';
  const open = h.slots.filter((s) => s.status === 'open');
  const readAloud = t('guides.read', {
    name,
    count: h.bookings.length,
    earned: formatINR(h.week_earned),
  });

  return (
    <ArtistScreen title={t('guides.dashboard')} back={false} readAloud={readAloud} mic={false}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={home.isRefetching}
            onRefresh={() => {
              home.refetch();
            }}
            colors={[colors.vermilion]}
          />
        }>
        <Card tone="ink">
          <Text variant="h1" color="white">
            {t('artist.hello', { name })}
          </Text>
          <Text variant="body" color="onDark">
            {t('guides.weekEarned', { amount: formatINR(h.week_earned) })}
          </Text>
        </Card>

        <Text variant="h2">{t('guides.upcoming')}</Text>
        {h.bookings.length === 0 ? (
          <Text variant="body" color="body">
            {t('guides.noBookings')}
          </Text>
        ) : (
          h.bookings.map((b) => (
            <Card key={b.id}>
              <View style={styles.row}>
                <Icon name="account-clock" size={28} color="vermilion" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="title">{b.customer}</Text>
                  <Text
                    variant="body"
                    color="body">{`${formatShowTime(b.starts_at, t)} · ${b.hours} h`}</Text>
                  {b.show_title ? (
                    <Text variant="caption" color="muted">
                      {b.show_title}
                    </Text>
                  ) : null}
                  {b.customer_phone ? (
                    <Text variant="label" weight="bold">
                      {b.customer_phone}
                    </Text>
                  ) : null}
                </View>
                <Text variant="title">{formatINR(b.amount)}</Text>
              </View>
            </Card>
          ))
        )}

        <Text variant="h2">{t('guides.slots')}</Text>
        <Card>
          <Text variant="body" color="body">
            {t('guides.addSlotBody')}
          </Text>
          <View style={styles.wrap}>
            <Chip
              label={
                day
                  ? `${formatShowTime(day.toISOString(), t).split(' · ')[0]} ${formatTime(day.toISOString())}`
                  : t('guides.pickStart')
              }
              icon="calendar-clock"
              selected={!!day}
              onPress={() =>
                picker.open({
                  mode: 'date',
                  value: day ?? new Date(),
                  min: new Date(),
                  onPick: (d) =>
                    picker.open({
                      mode: 'time',
                      value: day ?? new Date(new Date(d).setHours(10, 0, 0, 0)),
                      onPick: (tm) => {
                        const x = new Date(d);
                        x.setHours(tm.getHours(), tm.getMinutes(), 0, 0);
                        setDay(x);
                      },
                    }),
                })
              }
            />
            {HOURS.map((n) => (
              <Chip key={n} label={`${n} h`} selected={hours === n} onPress={() => setHours(n)} />
            ))}
          </View>
          <Button
            label={t('guides.addSlot')}
            icon="plus"
            fullWidth
            disabled={!day}
            loading={busy}
            onPress={() =>
              run(
                () => apiPost('/me/guide/slots', { starts_at: day!.toISOString(), hours }),
                t('guides.slotAdded'),
              ).then(() => setDay(null))
            }
            style={{ marginTop: spacing.md }}
          />
        </Card>
        {open.map((s) => (
          <View key={s.id} style={styles.slot}>
            <Icon name="calendar-check-outline" size={22} color="success" />
            <Text
              variant="bodyStrong"
              style={{
                flex: 1,
              }}>{`${formatShowTime(s.starts_at, t)} – ${formatTime(s.ends_at)}`}</Text>
            <IconButton
              icon="delete-outline"
              variant="soft"
              size={44}
              accessibilityLabel={t('guides.removeSlot')}
              onPress={() => run(() => api(`/me/guide/slots/${s.id}`, { method: 'DELETE' }))}
            />
          </View>
        ))}
        {h.slots.filter((s) => s.status === 'booked').length > 0 && (
          <Badge
            kind="success"
            label={t('guides.bookedSlots', {
              count: h.slots.filter((s) => s.status === 'booked').length,
            })}
          />
        )}

        <Text variant="h2">{t('guides.profile')}</Text>
        <Card>
          <View style={{ gap: spacing.md }}>
            <TextField
              label={t('guides.rateHour')}
              value={form.rate}
              onChangeText={(v) => setForm({ ...form, rate: v.replace(/\D/g, '') })}
              keyboardType="number-pad"
              prefix="₹"
            />
            <TextField
              label={t('guides.rateDay')}
              value={form.day}
              onChangeText={(v) => setForm({ ...form, day: v.replace(/\D/g, '') })}
              keyboardType="number-pad"
              prefix="₹"
            />
            <Text variant="label" weight="bold">
              {t('guides.speaks')}
            </Text>
            <View style={styles.wrap}>
              {LANGUAGES.map((l) => (
                <Chip
                  key={l.code}
                  label={l.native}
                  selected={form.langs.includes(l.code)}
                  onPress={() =>
                    setForm({
                      ...form,
                      langs: form.langs.includes(l.code)
                        ? form.langs.filter((x) => x !== l.code)
                        : [...form.langs, l.code],
                    })
                  }
                />
              ))}
            </View>
            <TextField
              label={t('guides.areas')}
              value={form.areas}
              onChangeText={(v) => setForm({ ...form, areas: v })}
              hint={t('guides.areasHint')}
            />
            <Text variant="label" weight="bold">
              {t('guides.meetingPoints')}
            </Text>
            {form.points.map((m, i) => (
              <View key={`${m.name}-${i}`} style={styles.slot}>
                <Icon name="map-marker" size={20} color="vermilion" />
                <Text variant="body" style={{ flex: 1 }}>
                  {m.name}
                </Text>
                <IconButton
                  icon="close"
                  variant="plain"
                  size={40}
                  accessibilityLabel={t('guides.removeSlot')}
                  onPress={() =>
                    setForm({ ...form, points: form.points.filter((_, j) => j !== i) })
                  }
                />
              </View>
            ))}
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <TextField
                  label={t('guides.newPoint')}
                  value={newPoint}
                  onChangeText={setNewPoint}
                />
              </View>
              <IconButton
                icon="plus"
                variant="ink"
                accessibilityLabel={t('guides.addPoint')}
                disabled={!newPoint.trim()}
                onPress={() => {
                  setForm({
                    ...form,
                    points: [...form.points, { name: newPoint.trim(), lat: at.lat, lng: at.lng }],
                  });
                  setNewPoint('');
                }}
                style={{ marginTop: 22 }}
              />
            </View>
            <TextField
              label={t('guides.bio')}
              value={form.bio}
              onChangeText={(v) => setForm({ ...form, bio: v })}
              multiline
              maxLength={600}
            />
            <Button
              label={t('guides.save')}
              icon="content-save"
              fullWidth
              loading={busy}
              onPress={() =>
                run(
                  () =>
                    api('/me/guide', {
                      method: 'PATCH',
                      body: {
                        rate_hour: Number(form.rate) || 0,
                        rate_day: Number(form.day) || null,
                        languages: form.langs,
                        areas: form.areas
                          .split(',')
                          .map((a) => a.trim())
                          .filter(Boolean),
                        bio: form.bio.trim() || null,
                        meeting_points: form.points,
                      },
                    }),
                  t('guides.saved'),
                )
              }
            />
          </View>
        </Card>

        <Button
          label={t('artist.switchToCustomer')}
          icon="swap-horizontal"
          variant="ghost"
          onPress={() => {
            setMode('customer');
            router.replace('/explore');
          }}
          style={{ alignSelf: 'center' }}
        />
      </ScrollView>
      {picker.element}
    </ArtistScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
});
