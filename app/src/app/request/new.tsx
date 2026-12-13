import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  Card,
  Chip,
  IconButton,
  MicButton,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { useVoiceInput } from '@/features/agent/useVoiceInput';
import { ArtFormPicker } from '@/features/artist/ArtFormPicker';
import { useDateTimePicker } from '@/features/artist/useDateTimePicker';
import { formatDay } from '@/features/private/format';
import { apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatTime } from '@/lib/datetime';
import { friendlyError } from '@/lib/errors';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useSearchPoint } from '@/lib/location';
import { useNow } from '@/lib/useNow';
import { useArtForms } from '@/lib/queries';
import { colors, shadow, spacing } from '@/lib/theme';
import type { PrivateRequest } from '@/lib/types';

const EVENTS = ['school', 'wedding', 'corporate', 'festival', 'hotel', 'private'] as const;
const DURATIONS = [30, 45, 60, 90, 120];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

type Extract = {
  transcript: { original: string };
  fields: Record<string, string | number | null>;
};

/** Organisers ask folk artists for a private performance (CLAUDE.md §5.1). Form or voice. */
export default function NewRequest() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const at = useSearchPoint();
  const me = useAuth((s) => s.profile);
  const forms = useArtForms();
  const picker = useDateTimePicker();
  const [eventKey, setEventKey] = useState<(typeof EVENTS)[number] | null>(null);
  const [eventText, setEventText] = useState('');
  const [org, setOrg] = useState('');
  const [artForm, setArtForm] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [duration, setDuration] = useState(60);
  const [audience, setAudience] = useState('');
  const [budget, setBudget] = useState('');
  const [place, setPlace] = useState(at.label ?? '');
  const [notes, setNotes] = useState('');
  const [heard, setHeard] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const voice = useVoiceInput<Extract>(
    '/agent/extract-voice',
    (res) => {
      const f = res.fields;
      setHeard(res.transcript.original);
      if (f.event_type) setEventText(String(f.event_type));
      if (f.organisation) setOrg(String(f.organisation));
      if (f.art_form) {
        const name = String(f.art_form).toLowerCase();
        const hit = (forms.data ?? []).find(
          (a) =>
            a.slug === name || a.name.toLowerCase() === name || a.name.toLowerCase().includes(name),
        );
        if (hit) setArtForm(hit.slug);
      }
      if (typeof f.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.date)) setDate(f.date);
      if (typeof f.time === 'string' && /^\d{1,2}:\d{2}$/.test(f.time))
        setTime(f.time.padStart(5, '0'));
      if (f.duration_min) setDuration(Number(f.duration_min));
      if (f.audience_size) setAudience(String(f.audience_size));
      if (f.budget) setBudget(String(f.budget));
      if (f.location_text) setPlace(String(f.location_text));
      if (f.notes) setNotes(String(f.notes));
      haptic.confirm();
    },
    (e) => toast.show({ message: friendlyError(e, t), icon: 'alert' }),
  );

  const eventType = eventText.trim() || (eventKey ? t(`request.events.${eventKey}`) : '');
  const ready = !!eventType && !!date && Number(budget) > 0;
  const now = useNow(60_000);
  const tomorrow = new Date(now + 86_400_000);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await apiPost<PrivateRequest>('/requests', {
        event_type: eventType,
        organisation: org.trim() || undefined,
        contact_name: me?.name ?? undefined,
        art_form: artForm ?? undefined,
        event_date: date,
        start_time: time ?? undefined,
        duration_min: duration,
        audience_size: Number(audience) || undefined,
        budget: Number(budget),
        location_text: place.trim() || undefined,
        lat: at.lat,
        lng: at.lng,
        notes: notes.trim() || undefined,
      });
      haptic.confirm();
      toast.show({ message: t('request.sent', { count: r.sent_to }), icon: 'send-check' });
      router.replace(`/my-requests/${r.id}`);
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
        <Text variant="h2" style={{ flex: 1 }}>
          {t('request.newTitle')}
        </Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: 120 + insets.bottom }]}
          keyboardShouldPersistTaps="handled">
          <Text variant="body" color="body">
            {t('request.intro')}
          </Text>

          <Card tone="ink">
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
                onPress={() => voice.toggle({ form: 'request' })}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="title" color="white">
                  {t('agent.speakIt')}
                </Text>
                <Text variant="caption" color="onDark">
                  {heard ?? t('request.speakHint')}
                </Text>
              </View>
            </View>
          </Card>

          <Section title={t('request.event')}>
            <View style={styles.wrap}>
              {EVENTS.map((k) => (
                <Chip
                  key={k}
                  label={t(`request.events.${k}`)}
                  selected={eventKey === k && !eventText}
                  onPress={() => {
                    setEventKey(k);
                    setEventText('');
                  }}
                />
              ))}
            </View>
            <TextField
              label={t('request.eventOther')}
              value={eventText}
              onChangeText={setEventText}
              placeholder={t('request.eventOtherHint')}
            />
            <TextField
              label={t('request.organisation')}
              value={org}
              onChangeText={setOrg}
              placeholder={t('request.organisationHint')}
            />
          </Section>

          <Section title={t('request.artForm')}>
            <Chip
              label={t('request.anyArtForm')}
              selected={!artForm}
              onPress={() => setArtForm(null)}
            />
            <ArtFormPicker
              value={artForm ? [artForm] : []}
              onChange={(s) => setArtForm(s[0] ?? null)}
            />
          </Section>

          <Section title={t('detail.when')}>
            <View style={styles.wrap}>
              <Chip
                label={date ? formatDay(date, t) : t('request.pickDate')}
                icon="calendar-month-outline"
                selected={!!date}
                onPress={() =>
                  picker.open({
                    mode: 'date',
                    value: date ? new Date(`${date}T12:00:00`) : tomorrow,
                    min: tomorrow,
                    max: new Date(Date.now() + 730 * 86_400_000),
                    onPick: (d) => setDate(ymd(d)),
                  })
                }
              />
              <Chip
                label={time ? formatTime(`2026-01-01T${time}:00+05:30`) : t('request.pickTime')}
                icon="clock-outline"
                selected={!!time}
                onPress={() =>
                  picker.open({
                    mode: 'time',
                    value: new Date(`2026-01-01T${time ?? '18:00'}:00`),
                    onPick: (d) => setTime(hm(d)),
                  })
                }
              />
            </View>
            <View style={styles.wrap}>
              {DURATIONS.map((m) => (
                <Chip
                  key={m}
                  label={t('show.minutes', { count: m })}
                  selected={duration === m}
                  onPress={() => setDuration(m)}
                />
              ))}
            </View>
          </Section>

          <Section title={t('request.details')}>
            <TextField
              label={t('request.audience')}
              value={audience}
              onChangeText={(v) => setAudience(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              icon="account-group-outline"
            />
            <TextField
              label={t('request.budget')}
              value={budget}
              onChangeText={(v) => setBudget(v.replace(/\D/g, '').slice(0, 8))}
              keyboardType="number-pad"
              prefix="₹"
              hint={t('request.budgetHint')}
            />
            <TextField
              label={t('request.place')}
              value={place}
              onChangeText={setPlace}
              icon="map-marker-outline"
            />
            <TextField
              label={t('request.notes')}
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholder={t('request.notesHint')}
            />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Text variant="h2">{Number(budget) ? formatINR(Number(budget)) : '—'}</Text>
          <Text variant="caption" color="muted">
            {date ? formatDay(date, t) : t('request.pickDate')}
          </Text>
        </View>
        <Button
          label={t('request.send')}
          size="lg"
          disabled={!ready}
          loading={busy}
          onPress={submit}
          style={{ minWidth: 160 }}
        />
      </View>
      {picker.element}
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm + 4 }}>
      <Text variant="h2">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  scroll: { padding: spacing.md, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
