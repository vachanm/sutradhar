import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import {
  ArtFormPlaceholder,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfirmActionCard,
  EventCard,
  Icon,
  IconButton,
  MicButton,
  Skeleton,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useVoiceInput } from '@/features/agent/useVoiceInput';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { FairPriceCard } from '@/features/artist/FairPriceCard';
import { ArtFormPicker } from '@/features/artist/ArtFormPicker';
import { useDateTimePicker } from '@/features/artist/useDateTimePicker';
import { VenuePicker } from '@/features/artist/VenuePicker';
import { nextDays } from '@/features/customer/filters';
import { api, apiGet, apiPost } from '@/lib/api';
import { formatShowTime, formatTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { PLACES } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { useArtForms, useManagedShow, useMyArtist, usePriceSuggestion } from '@/lib/queries';
import { colors, radius, shadow, spacing } from '@/lib/theme';
import type { Venue } from '@/lib/types';
import { pickPhoto, uploadPhoto } from '@/lib/upload';
import { useNow } from '@/lib/useNow';

type Step = 'what' | 'when' | 'where' | 'price' | 'photo' | 'preview';
type ExtractResp = {
  transcript: { original: string; english: string };
  fields: Record<string, string | number | null>;
};
const STEPS: Step[] = ['what', 'when', 'where', 'price', 'photo', 'preview'];
const TIMES = ['10:00', '11:00', '16:00', '17:00', '18:00', '19:00', '19:30', '20:00'];
const DURATIONS = [45, 60, 90, 120, 180];

type Draft = {
  artForm?: string;
  title: string;
  date?: string; // YYYY-MM-DD (IST)
  time?: string; // HH:MM (IST)
  duration: number;
  venue?: Venue;
  seats: number;
  price?: number;
  photoUrl?: string;
  description: string;
  storyLanguages: string[];
};

const istIso = (date: string, time: string) => `${date}T${time}:00+05:30`;
const pad = (n: number) => String(n).padStart(2, '0');
/** Phone pickers return local time; phones in India run on IST. */
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const formatDuration = (min: number, t: TFunction) =>
  min >= 60
    ? t('host.hoursMinutes', { h: Math.floor(min / 60), m: min % 60 })
    : t('show.minutes', { count: min });
function splitIst(iso: string) {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}

/** Host a show: what → when → where → seats & fair price → photo & words → preview → publish. */
export default function Host() {
  const { t } = useTranslation();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const artist = useMyArtist();
  const existing = useManagedShow(editId);

  // Wait for what we need, then mount the form once with its starting values.
  if (!artist.data || (editId && !existing.data)) {
    return (
      <ArtistScreen title={editId ? t('host.editTitle') : t('artist.hostShow')}>
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton height={60} />
          <Skeleton height={200} />
        </View>
      </ArtistScreen>
    );
  }
  let initial: Draft;
  if (editId && existing.data) {
    const s = existing.data;
    const { date, time } = splitIst(s.starts_at);
    initial = {
      artForm: s.art_form,
      title: s.title,
      date,
      time,
      duration: s.duration_min,
      venue: { ...s.venue, capacity: null, distance_km: null },
      seats: s.seats_total,
      price: s.price,
      photoUrl: s.media.find((m) => m.startsWith('http')),
      description: s.description_raw ?? '',
      storyLanguages: s.story_languages,
    };
  } else {
    const f = artist.data.art_forms[0];
    initial = {
      artForm: f?.slug,
      title: f?.name ?? '',
      duration: 60,
      seats: 50,
      description: '',
      storyLanguages: [],
    };
  }
  return <HostForm key={editId ?? 'new'} editId={editId} initial={initial} />;
}

function HostForm({ editId, initial }: { editId?: string; initial: Draft }) {
  const { t } = useTranslation();
  const now = useNow(30_000);
  const [draftId, setDraftId] = useState<string | undefined>();
  const qc = useQueryClient();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const artist = useMyArtist();
  const artForms = useArtForms();

  const [step, setStep] = useState<Step>('what');
  const [d, setD] = useState<Draft>(initial);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  // Voice-filled form (CLAUDE.md §4.3): say the whole show, review the filled steps.
  const voice = useVoiceInput<ExtractResp>(
    '/agent/extract-voice',
    async (res) => {
      setHeard(res.transcript.original);
      const f = res.fields;
      const p: Partial<Draft> = {};
      if (f.art_form && artForms.data?.some((a) => a.slug === f.art_form))
        p.artForm = String(f.art_form);
      if (f.title) p.title = String(f.title);
      if (typeof f.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.date)) p.date = f.date;
      if (typeof f.time === 'string' && /^\d{1,2}:\d{2}$/.test(f.time))
        p.time = f.time.padStart(5, '0');
      if (f.duration_min) p.duration = Number(f.duration_min);
      if (f.seats) p.seats = Number(f.seats);
      if (f.price != null) p.price = Number(f.price);
      if (f.description) p.description = String(f.description);
      if (f.venue_name) {
        const name = String(f.venue_name);
        const word = name.split(/\s+/).sort((x, y) => y.length - x.length)[0] ?? name;
        for (const q of [name, word]) {
          const vs = await apiGet<Venue[]>(
            `/venues?q=${encodeURIComponent(q)}&lat=${home.lat}&lng=${home.lng}&limit=3`,
          ).catch(() => []);
          if (vs[0]) {
            p.venue = vs[0];
            if (!p.seats && vs[0].capacity) p.seats = vs[0].capacity;
            break;
          }
        }
      }
      const next = { ...d, ...p };
      setD(next);
      haptic.confirm();
      const filled = Object.keys(p).length;
      if (filled)
        toast.show({ message: t('agent.filled', { count: filled }), icon: 'check-circle' });
      const missing: Step | undefined =
        !next.artForm || next.title.trim().length < 3
          ? 'what'
          : !next.date || !next.time
            ? 'when'
            : !next.venue
              ? 'where'
              : next.price == null
                ? 'price'
                : undefined;
      setStep(missing ?? 'preview');
    },
    (e) => setError(friendlyError(e, t)),
  );

  const home =
    artist.data?.lat != null ? { lat: artist.data.lat, lng: artist.data.lng! } : PLACES.munnar;
  const price = usePriceSuggestion({ art_form: d.artForm, venue_id: d.venue?.id, seats: d.seats });
  const formName = artForms.data?.find((a) => a.slug === d.artForm)?.name ?? '';
  const formIcon = artForms.data?.find((a) => a.slug === d.artForm)?.icon;

  const index = STEPS.indexOf(step);
  // Shows go on sale at least 30 minutes before they start (same rule as the server).
  const tooSoon =
    !!d.date && !!d.time && new Date(istIso(d.date, d.time)).getTime() < now + 30 * 60_000;
  const canNext = {
    what: !!d.artForm && d.title.trim().length >= 3,
    when: !!d.date && !!d.time && !tooSoon,
    where: !!d.venue,
    price: d.seats > 0 && d.price != null && d.price >= 0,
    photo: !uploading,
    preview: true,
  }[step];

  const body = () => ({
    venue_id: d.venue!.id,
    art_form: d.artForm!,
    title: d.title.trim(),
    description: d.description.trim() || null,
    starts_at: istIso(d.date!, d.time!),
    duration_min: d.duration,
    seats_total: d.seats,
    price: d.price!,
    media: d.photoUrl ? [d.photoUrl] : [],
    story_languages: d.storyLanguages,
  });

  /** Create or update the draft; returns its id. A retry reuses the same draft. */
  const saveDraft = async (): Promise<string> => {
    const id = editId ?? draftId;
    if (id) {
      const { art_form: _skip, ...rest } = body();
      await api(`/shows/${id}`, { method: 'PATCH', body: editId ? rest : body() });
      return id;
    }
    const s = await apiPost<{ id: string }>('/shows', body());
    setDraftId(s.id);
    return s.id;
  };

  const run = async (publish: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const id = await saveDraft();
      if (publish) {
        await apiPost(`/shows/${id}/publish`);
        haptic.confirm();
        toast.show({
          message: t('undo.published'),
          icon: 'check-circle',
          onUndo: async () => {
            await apiPost(`/shows/${id}/unpublish`).catch(() => {});
            qc.invalidateQueries();
            toast.show({ message: t('undo.undone'), icon: 'undo-variant' });
          },
        });
      }
      qc.invalidateQueries({ queryKey: ['my-shows'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['shows'] });
      qc.invalidateQueries({ queryKey: ['managed-show', id] });
      setConfirm(false);
      router.replace(`/manage/${id}${publish ? '?published=1' : ''}`);
    } catch (e) {
      setConfirm(false);
      setError(friendlyError(e, t));
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  const days = nextDays(14);
  const dayNames = t('time.days', { returnObjects: true }) as string[];
  const months = t('time.months', { returnObjects: true }) as string[];
  const picker = useDateTimePicker();
  const dateLabel = (iso: string) => {
    const dt = new Date(`${iso}T12:00:00`);
    return `${dayNames[dt.getDay()]} ${dt.getDate()} ${months[dt.getMonth()]}`;
  };
  const startsIso = d.date && d.time ? istIso(d.date, d.time) : undefined;

  return (
    <ArtistScreen
      title={editId ? t('host.editTitle') : t('artist.hostShow')}
      readAloud={t(`host.step.${step}`)}>
      <View style={styles.progress}>
        {STEPS.map((s, i) => (
          <View key={s} style={[styles.pip, i <= index && styles.pipOn]} />
        ))}
      </View>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 120 + insets.bottom }]}
        keyboardShouldPersistTaps="handled">
        <Card tone="sand" raised={false}>
          <View style={styles.row}>
            <MicButton
              state={
                voice.state === 'listening'
                  ? 'listening'
                  : voice.state === 'thinking'
                    ? 'thinking'
                    : 'idle'
              }
              size={64}
              showLabel={false}
              onPress={() => voice.toggle({ form: 'show' })}
            />
            <View style={{ flex: 1 }}>
              <Text variant="title">{t('agent.speakIt')}</Text>
              <Text variant="caption" color="body">
                {heard ?? t('agent.speakItHint')}
              </Text>
            </View>
          </View>
        </Card>
        <Text variant="h1">{t(`host.step.${step}`)}</Text>

        {step === 'what' && (
          <FadeInRise>
            <View style={{ gap: spacing.lg }}>
              <ArtFormPicker
                value={d.artForm ? [d.artForm] : []}
                suggested={artist.data?.art_forms.map((f) => f.slug)}
                onChange={(slugs, f) =>
                  patch({
                    artForm: slugs[0],
                    title: d.title && d.title !== formName ? d.title : (f?.name ?? d.title),
                  })
                }
              />
              <TextField
                label={t('host.showTitle')}
                value={d.title}
                onChangeText={(v) => patch({ title: v })}
                hint={t('host.showTitleHint')}
              />
            </View>
          </FadeInRise>
        )}

        {step === 'when' && (
          <FadeInRise>
            <View style={{ gap: spacing.lg }}>
              <Group title={t('host.day')}>
                {days.map((x) => (
                  <Chip
                    key={x.iso}
                    label={`${dayNames[x.dow]} ${x.day} ${months[x.month]}`}
                    selected={d.date === x.iso}
                    onPress={() => patch({ date: x.iso })}
                  />
                ))}
                <Chip
                  label={
                    d.date && !days.some((x) => x.iso === d.date)
                      ? dateLabel(d.date)
                      : t('host.otherDate')
                  }
                  icon="calendar-month-outline"
                  selected={!!d.date && !days.some((x) => x.iso === d.date)}
                  onPress={() =>
                    picker.open({
                      mode: 'date',
                      value: d.date ? new Date(`${d.date}T12:00:00`) : new Date(),
                      min: new Date(),
                      max: new Date(Date.now() + 400 * 86_400_000),
                      onPick: (dt) => patch({ date: ymd(dt) }),
                    })
                  }
                />
              </Group>
              <Group title={t('host.time')}>
                {TIMES.map((tm) => (
                  <Chip
                    key={tm}
                    label={formatTime(istIso('2026-01-01', tm))}
                    selected={d.time === tm}
                    onPress={() => patch({ time: tm })}
                  />
                ))}
                <Chip
                  label={
                    d.time && !TIMES.includes(d.time)
                      ? formatTime(istIso('2026-01-01', d.time))
                      : t('host.otherTime')
                  }
                  icon="clock-edit-outline"
                  selected={!!d.time && !TIMES.includes(d.time)}
                  onPress={() =>
                    picker.open({
                      mode: 'time',
                      value: new Date(`2026-01-01T${d.time ?? '18:00'}:00`),
                      onPick: (dt) => patch({ time: hm(dt) }),
                    })
                  }
                />
              </Group>
              {tooSoon && (
                <View style={styles.warn} accessibilityRole="alert">
                  <Icon name="clock-alert-outline" size={20} color="error" />
                  <Text variant="body" color="error" style={{ flex: 1 }}>
                    {t('errors.tooSoon')}
                  </Text>
                </View>
              )}
              <Group title={t('host.duration')}>
                {DURATIONS.map((m) => (
                  <Chip
                    key={m}
                    label={t('show.minutes', { count: m })}
                    selected={d.duration === m}
                    onPress={() => patch({ duration: m })}
                  />
                ))}
              </Group>
              <Card>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{t('host.customDuration')}</Text>
                    <Text variant="caption" color="body">
                      {formatDuration(d.duration, t)}
                    </Text>
                  </View>
                  <IconButton
                    icon="minus"
                    accessibilityLabel="−15"
                    size={52}
                    onPress={() => patch({ duration: Math.max(15, d.duration - 15) })}
                  />
                  <Text variant="h2" style={{ minWidth: 56, textAlign: 'center' }}>
                    {d.duration}
                  </Text>
                  <IconButton
                    icon="plus"
                    accessibilityLabel="+15"
                    variant="ink"
                    size={52}
                    onPress={() => patch({ duration: Math.min(600, d.duration + 15) })}
                  />
                </View>
              </Card>
            </View>
          </FadeInRise>
        )}

        {step === 'where' && (
          <VenuePicker
            at={home}
            value={d.venue}
            onChange={(v) => patch({ venue: v, seats: v.capacity ?? d.seats })}
          />
        )}

        {step === 'price' && (
          <FadeInRise>
            <View style={{ gap: spacing.lg }}>
              <Card>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{t('booking.seats')}</Text>
                    {d.venue?.capacity ? (
                      <Text variant="caption" color="body">
                        {t('host.capacity', { count: d.venue.capacity })}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.row}>
                    <IconButton
                      icon="minus"
                      accessibilityLabel="−5"
                      size={52}
                      onPress={() => patch({ seats: Math.max(1, d.seats - 5) })}
                    />
                    <TextInput
                      value={String(d.seats)}
                      onChangeText={(v) => {
                        const n = Number(v.replace(/\D/g, '').slice(0, 4));
                        patch({ seats: Math.min(5000, n) });
                      }}
                      onBlur={() => patch({ seats: Math.max(1, d.seats) })}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      accessibilityLabel={t('booking.seats')}
                      style={styles.seatInput}
                    />
                    <IconButton
                      icon="plus"
                      accessibilityLabel="+5"
                      variant="ink"
                      size={52}
                      onPress={() => patch({ seats: Math.min(5000, d.seats + 5) })}
                    />
                  </View>
                </View>
              </Card>
              <FairPriceCard
                suggestion={price.data}
                loading={price.isLoading}
                price={d.price}
                onPick={(p) => patch({ price: p })}
              />
              <TextField
                label={t('host.ticketPrice')}
                value={d.price != null ? String(d.price) : ''}
                onChangeText={(v) => {
                  const n = v.replace(/\D/g, '').slice(0, 6);
                  patch({ price: n ? Number(n) : undefined });
                }}
                keyboardType="number-pad"
                prefix="₹"
              />
            </View>
          </FadeInRise>
        )}

        {step === 'photo' && (
          <FadeInRise>
            <View style={{ gap: spacing.lg }}>
              <View style={styles.photoBox}>
                {d.photoUrl ? (
                  <Image
                    source={{ uri: d.photoUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <ArtFormPlaceholder
                    artForm={d.artForm ?? 'theatre'}
                    iconSlug={formIcon}
                    style={StyleSheet.absoluteFill}
                  />
                )}
              </View>
              <View style={styles.row}>
                {(['camera', 'library'] as const).map((src) => (
                  <Button
                    key={src}
                    label={t(src === 'camera' ? 'host.takePhoto' : 'host.choosePhoto')}
                    icon={src === 'camera' ? 'camera' : 'image-multiple'}
                    variant="secondary"
                    size="lg"
                    style={{ flex: 1 }}
                    fullWidth
                    loading={uploading}
                    onPress={async () => {
                      setError(null);
                      const uri = await pickPhoto(src);
                      if (!uri) return;
                      setUploading(true);
                      try {
                        patch({ photoUrl: await uploadPhoto(uri) });
                        haptic.confirm();
                      } catch (e) {
                        setError(friendlyError(e, t));
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                ))}
              </View>
              <TextField
                label={t('host.description')}
                hint={t('host.descriptionHint')}
                value={d.description}
                onChangeText={(v) => patch({ description: v })}
                multiline
                style={{ minHeight: 120, textAlignVertical: 'top' }}
              />
              <Group title={t('host.storyLanguages')}>
                {LANGUAGES.map((l) => (
                  <Chip
                    key={l.code}
                    label={l.native}
                    selected={d.storyLanguages.includes(l.code)}
                    onPress={() =>
                      patch({
                        storyLanguages: d.storyLanguages.includes(l.code)
                          ? d.storyLanguages.filter((x) => x !== l.code)
                          : [...d.storyLanguages, l.code],
                      })
                    }
                  />
                ))}
              </Group>
            </View>
          </FadeInRise>
        )}

        {step === 'preview' && startsIso && d.venue && d.price != null && (
          <FadeInRise>
            <View style={{ gap: spacing.md }}>
              <Text variant="body" color="body">
                {t('host.previewIntro')}
              </Text>
              <EventCard
                title={d.title}
                troupe={artist.data?.troupe_name ?? ''}
                artForm={d.artForm ?? 'theatre'}
                artFormIcon={formIcon}
                artFormLabel={formName}
                image={mediaSource(d.photoUrl)}
                when={formatShowTime(startsIso, t)}
                venue={d.venue.name}
                price={d.price}
                seatsLeft={d.seats}
                seatsTotal={d.seats}
                verified={artist.data?.verified}
              />
              {d.description ? (
                <Card tone="sand" raised={false}>
                  <Text variant="body" color="body">
                    {d.description}
                  </Text>
                </Card>
              ) : null}
            </View>
          </FadeInRise>
        )}

        {error && (
          <View style={styles.row} accessibilityRole="alert">
            <Icon name="alert-circle" size={22} color="error" />
            <Text variant="body" color="error" style={{ flex: 1 }}>
              {error}
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        {index > 0 && (
          <IconButton
            icon="arrow-left"
            accessibilityLabel={t('story.previous')}
            size={60}
            onPress={() => setStep(STEPS[index - 1])}
          />
        )}
        {step === 'preview' ? (
          <>
            <Button
              label={t('host.saveDraft')}
              icon="content-save-outline"
              variant="secondary"
              size="lg"
              loading={busy && !confirm}
              onPress={() => run(false)}
            />
            <Button
              label={t('host.publish')}
              icon="send"
              size="lg"
              style={{ flex: 1 }}
              fullWidth
              onPress={() => setConfirm(true)}
            />
          </>
        ) : (
          <Button
            label={t('onboarding.next')}
            iconRight="arrow-right"
            size="lg"
            style={{ flex: 1 }}
            fullWidth
            disabled={!canNext}
            onPress={() => {
              haptic.press();
              setStep(STEPS[index + 1]);
            }}
          />
        )}
      </View>

      <BottomSheet visible={confirm} onClose={() => setConfirm(false)}>
        {startsIso && d.venue && d.price != null && (
          <ConfirmActionCard
            title={t('host.publishTitle')}
            summary={d.title}
            rows={[
              {
                label: t('detail.when'),
                value: formatShowTime(startsIso, t),
                icon: 'calendar-clock',
              },
              { label: t('detail.venue'), value: d.venue.name, icon: 'map-marker-outline' },
              { label: t('booking.seats'), value: String(d.seats), icon: 'seat-outline' },
              { label: t('host.ticketPrice'), value: formatINR(d.price), icon: 'ticket-outline' },
            ]}
            busy={busy}
            onYes={() => run(true)}
            onNo={() => setConfirm(false)}
          />
        )}
      </BottomSheet>
      {picker.element}
    </ArtistScreen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="eyebrow" color="vermilion">
        {title}
      </Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  pip: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.sand },
  pipOn: { backgroundColor: colors.vermilion },
  scroll: { padding: spacing.md, gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  warn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  seatInput: {
    minWidth: 72,
    minHeight: 52,
    textAlign: 'center',
    fontSize: 26,
    fontFamily: 'DMSans_800ExtraBold',
    color: colors.ink,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
    paddingHorizontal: spacing.sm,
  },
  photoBox: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.sand,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 4,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    ...shadow.raised,
  },
});
