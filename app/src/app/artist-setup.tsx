import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Icon, MicButton, QtyStepper, Text, TextField } from '@/components/ui';
import { useVoiceInput } from '@/features/agent/useVoiceInput';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { currentLanguage } from '@/i18n';
import { apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { LANGUAGES } from '@/lib/languages';
import { PLACES, currentCoords, type Coords, type PlaceKey } from '@/lib/location';
import { useMode } from '@/lib/mode';
import { useArtForms } from '@/lib/queries';
import { spacing } from '@/lib/theme';
import { ArtFormPicker } from '@/features/artist/ArtFormPicker';
import { useSpeaker } from '@/lib/voice';

const RADII = [25, 50, 100, 250, 500];

/** Voice-led onboarding: the app asks, the artist answers (CLAUDE.md §5.2). */
const QUESTIONS = [
  { field: 'name', key: 'voice.q.name' },
  { field: 'troupe_name', key: 'voice.q.troupe' },
  { field: 'art_forms', key: 'voice.q.artForms' },
  { field: 'troupe_size', key: 'voice.q.size' },
  { field: 'home_place', key: 'voice.q.home' },
  { field: 'travel_radius_km', key: 'voice.q.travel' },
  { field: 'usual_fee', key: 'voice.q.fee' },
  { field: 'languages', key: 'voice.q.languages' },
] as const;

type ExtractResp = {
  transcript: { original: string };
  fields: Record<string, string | number | string[] | null>;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\u0900-\u0dff]+/g, '');

/** Artist onboarding (form). Phase 5 adds the voice-led version on top of this. */
export default function ArtistSetup() {
  const { t } = useTranslation();
  const profile = useAuth((s) => s.profile);
  const refreshProfile = useAuth((s) => s.refreshProfile);
  const setMode = useMode((s) => s.setMode);
  const artForms = useArtForms();

  const [name, setName] = useState(profile?.name ?? '');
  const [troupe, setTroupe] = useState('');
  const [forms, setForms] = useState<string[]>([]);
  const [size, setSize] = useState(4);
  const [home, setHome] = useState<{ label: string; coords: Coords } | null>(null);
  const [radiusKm, setRadiusKm] = useState(100);
  const [fee, setFee] = useState('');
  const [langs, setLangs] = useState<string[]>([currentLanguage()]);
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qi, setQi] = useState<number | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const speaker = useSpeaker();

  const ask = (i: number) => {
    if (i >= QUESTIONS.length) {
      setQi(null);
      speaker.speak(t('voice.done'));
      return;
    }
    setQi(i);
    setHeard(null);
    speaker.speak(t(QUESTIONS[i].key));
  };

  const applyField = (field: string, value: ExtractResp['fields'][string]) => {
    if (value == null) return;
    const list = Array.isArray(value) ? value.map(String) : [String(value)];
    switch (field) {
      case 'name':
        setName(list[0]);
        break;
      case 'troupe_name':
        setTroupe(list[0]);
        break;
      case 'art_forms': {
        // Exact name match first; otherwise a long-enough word inside the name.
        const slugs = (artForms.data ?? [])
          .filter((a) =>
            list.some((w) => {
              const n = norm(a.name);
              const s = norm(w);
              return (
                n === s || norm(a.slug) === s || (s.length >= 5 && (n.includes(s) || s.includes(n)))
              );
            }),
          )
          .slice(0, 6)
          .map((a) => a.slug);
        if (slugs.length) setForms((f) => [...new Set([...f, ...slugs])]);
        break;
      }
      case 'troupe_size':
        setSize(Math.max(1, Math.min(60, Number(list[0]) || 1)));
        break;
      case 'home_place': {
        const k = (Object.keys(PLACES) as PlaceKey[]).find((p) =>
          norm(list[0]).includes(norm(PLACES[p].name)),
        );
        if (k) setHome({ label: k, coords: PLACES[k] });
        break;
      }
      case 'travel_radius_km': {
        const km = Number(list[0]) || 100;
        setRadiusKm(RADII.reduce((a, b) => (Math.abs(b - km) < Math.abs(a - km) ? b : a)));
        break;
      }
      case 'usual_fee':
        setFee(String(Number(list[0]) || ''));
        break;
      case 'languages': {
        const codes = LANGUAGES.filter((l) =>
          list.some((w) =>
            [l.code, l.english, l.native].some(
              (x) => norm(x) === norm(w) || norm(w).includes(norm(x)),
            ),
          ),
        ).map((l) => l.code);
        if (codes.length) setLangs((x) => [...new Set([...x, ...codes])]);
        break;
      }
    }
  };

  const voice = useVoiceInput<ExtractResp>(
    '/agent/extract-voice',
    (res) => {
      if (qi == null) return;
      setHeard(res.transcript.original);
      const field = QUESTIONS[qi].field;
      applyField(field, res.fields[field]);
      haptic.confirm();
      ask(qi + 1);
    },
    (e) => setError(friendlyError(e, t)),
  );

  const ready = name.trim().length >= 2 && troupe.trim().length >= 2 && forms.length > 0 && !!home;
  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const submit = async () => {
    if (!ready || !home) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost('/artists', {
        name: name.trim(),
        troupe_name: troupe.trim(),
        art_forms: forms,
        troupe_size: size,
        lat: home.coords.lat,
        lng: home.coords.lng,
        travel_radius_km: radiusKm,
        usual_fee: fee ? Number(fee) : undefined,
        languages: langs,
      });
      await refreshProfile();
      setMode('artist');
      haptic.confirm();
      router.replace('/home');
    } catch (e) {
      setError(friendlyError(e, t));
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ArtistScreen
      title={t('artistSetup.title')}
      back={false}
      readAloud={t('artistSetup.intro')}
      mic={false}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text variant="body" color="body">
          {t('artistSetup.intro')}
        </Text>
        {qi == null ? (
          <Button
            label={t('voice.answerByVoice')}
            icon="microphone"
            size="lg"
            fullWidth
            onPress={() => ask(0)}
          />
        ) : (
          <Card tone="ink">
            <Text variant="eyebrow" color="turmeric">
              {`${qi + 1} / ${QUESTIONS.length}`}
            </Text>
            <Text variant="h2" color="paper">
              {t(QUESTIONS[qi].key)}
            </Text>
            {heard && (
              <Text variant="caption" color="onDark">
                {heard}
              </Text>
            )}
            <View style={[styles.row, { marginTop: spacing.md }]}>
              <MicButton
                state={
                  voice.state === 'listening'
                    ? 'listening'
                    : voice.state === 'thinking'
                      ? 'thinking'
                      : 'idle'
                }
                size={72}
                showLabel={false}
                onPress={() => voice.toggle({ form: 'artist', field: QUESTIONS[qi].field })}
              />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Button
                  label={t('voice.skip')}
                  icon="skip-next"
                  variant="ghostOnDark"
                  onPress={() => ask(qi + 1)}
                />
                <Button
                  label={t('voice.stop')}
                  icon="close"
                  variant="ghostOnDark"
                  onPress={() => setQi(null)}
                />
              </View>
            </View>
          </Card>
        )}
        <TextField
          label={t('artistSetup.name')}
          value={name}
          onChangeText={setName}
          icon="account"
          autoComplete="name"
        />
        <TextField
          label={t('artistSetup.troupe')}
          value={troupe}
          onChangeText={setTroupe}
          icon="account-group"
        />

        <View style={{ gap: spacing.sm }}>
          <Text variant="title">{t('artistSetup.artForms')}</Text>
          <ArtFormPicker value={forms} onChange={(f) => setForms(f)} multiple max={6} />
        </View>

        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text variant="title">{t('artistSetup.troupeSize')}</Text>
              <Text variant="caption" color="body">
                {t('artistSetup.troupeSizeHint')}
              </Text>
            </View>
            <QtyStepper
              value={size}
              max={60}
              onChange={setSize}
              label={t('artistSetup.troupeSize')}
            />
          </View>
        </Card>

        <Section title={t('artistSetup.home')}>
          <Button
            label={t('location.useGps')}
            icon="crosshairs-gps"
            variant={home?.label === 'gps' ? 'ink' : 'secondary'}
            loading={locBusy}
            onPress={async () => {
              setLocBusy(true);
              const c = await currentCoords();
              setLocBusy(false);
              if (c) setHome({ label: 'gps', coords: c });
              else setError(t('location.denied'));
            }}
          />
          {(Object.keys(PLACES) as PlaceKey[]).map((k) => (
            <Chip
              key={k}
              label={PLACES[k].name}
              icon="map-marker-outline"
              selected={home?.label === k}
              onPress={() => setHome({ label: k, coords: PLACES[k] })}
            />
          ))}
        </Section>

        <Section title={t('artistSetup.travel')}>
          {RADII.map((r) => (
            <Chip
              key={r}
              label={t('show.km', { km: r })}
              selected={radiusKm === r}
              onPress={() => setRadiusKm(r)}
            />
          ))}
        </Section>

        <TextField
          label={t('artistSetup.fee')}
          hint={t('artistSetup.feeHint')}
          value={fee}
          onChangeText={(v) => setFee(v.replace(/\D/g, '').slice(0, 7))}
          keyboardType="number-pad"
          prefix="₹"
        />

        <Section title={t('artistSetup.languages')}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.native}
              selected={langs.includes(l.code)}
              onPress={() => setLangs((x) => toggle(x, l.code))}
            />
          ))}
        </Section>

        {error && (
          <View style={styles.row}>
            <Icon name="alert-circle" size={22} color="error" />
            <Text variant="body" color="error" style={{ flex: 1 }}>
              {error}
            </Text>
          </View>
        )}
        <Button
          label={t('artistSetup.create')}
          icon="check-bold"
          size="lg"
          fullWidth
          disabled={!ready}
          loading={busy}
          onPress={submit}
        />
        <Button
          label={t('artistSetup.notArtist')}
          variant="ghost"
          onPress={() => {
            setMode('customer');
            router.replace('/explore');
          }}
          style={{ alignSelf: 'center' }}
        />
      </ScrollView>
    </ArtistScreen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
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
  scroll: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
