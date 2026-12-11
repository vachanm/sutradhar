import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Icon, QtyStepper, Text, TextField } from '@/components/ui';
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

const RADII = [25, 50, 100, 250, 500];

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
    <ArtistScreen title={t('artistSetup.title')} back={false}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text variant="body" color="body">
          {t('artistSetup.intro')}
        </Text>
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

        <Section title={t('artistSetup.artForms')}>
          {(artForms.data ?? []).map((a) => (
            <Chip
              key={a.slug}
              label={a.name}
              artForm={a.icon}
              selected={forms.includes(a.slug)}
              onPress={() => setForms((f) => toggle(f, a.slug))}
            />
          ))}
        </Section>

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
