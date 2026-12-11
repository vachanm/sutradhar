import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtFormIcon, KolamPattern, Lamp } from '@/components/motifs';
import { FadeInRise, PressableScale } from '@/components/motion';
import { Button, Chip, Icon, LanguagePicker, Text } from '@/components/ui';
import { currentLanguage, setLanguage } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { PLACES, useLocationStore, type PlaceKey } from '@/lib/location';
import { useMode } from '@/lib/mode';
import { INTERESTS, useOnboarding, type Interest } from '@/lib/onboarding';
import { colors, radius, spacing } from '@/lib/theme';

type Step = 'language' | 'who' | 'location' | 'interests';

/** First launch: language → why we use location → interests. */
export default function Onboarding() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('language');
  const [lang, setLang] = useState(currentLanguage());
  const [picked, setPicked] = useState<Interest[]>([]);
  const [busy, setBusy] = useState(false);
  const { source, place, setPlace, enableGps } = useLocationStore();
  const finish = useOnboarding((s) => s.finish);
  const { intent, setIntent } = useMode();
  // Artists skip "what do you enjoy".
  const STEPS: Step[] =
    intent === 'artist'
      ? ['language', 'who', 'location']
      : ['language', 'who', 'location', 'interests'];
  const index = STEPS.indexOf(step);

  const next = () => {
    haptic.press();
    if (index < STEPS.length - 1) setStep(STEPS[index + 1]);
    else {
      finish(picked);
      router.replace('/');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <KolamPattern color={colors.turmeric} opacity={0.12} size={30} />
        <View style={styles.progress}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.pip, i <= index && styles.pipOn]} />
          ))}
        </View>
        <Lamp size={64} />
        <Text variant="display" color="paper">
          {step === 'language'
            ? t('language.choose')
            : step === 'who'
              ? t('onboarding.whoTitle')
              : step === 'location'
                ? t('onboarding.locationTitle')
                : t('onboarding.interestsTitle')}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {step === 'language' && (
          <LanguagePicker
            value={lang}
            onChange={(c) => {
              setLang(c);
              setLanguage(c);
            }}
          />
        )}

        {step === 'who' && (
          <View style={{ gap: spacing.md }}>
            {(
              [
                {
                  key: 'customer',
                  icon: 'ticket-outline',
                  title: 'onboarding.whoCustomer',
                  body: 'onboarding.whoCustomerBody',
                },
                {
                  key: 'artist',
                  icon: 'drama-masks',
                  title: 'onboarding.whoArtist',
                  body: 'onboarding.whoArtistBody',
                },
              ] as const
            ).map((o, i) => {
              const on = intent === o.key;
              return (
                <FadeInRise key={o.key} index={i}>
                  <PressableScale
                    onPress={() => {
                      haptic.tap();
                      setIntent(o.key);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.who, on && styles.tileOn]}>
                    <Icon name={o.icon} size={40} color={on ? 'vermilion' : 'ink'} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="h2">{t(o.title)}</Text>
                      <Text variant="body" color="body">
                        {t(o.body)}
                      </Text>
                    </View>
                    {on && <Icon name="check-circle" size={26} color="vermilion" />}
                  </PressableScale>
                </FadeInRise>
              );
            })}
          </View>
        )}

        {step === 'location' && (
          <FadeInRise>
            <View style={{ gap: spacing.md }}>
              <View style={styles.why}>
                <Icon name="map-marker-radius" size={32} color="vermilion" />
                <Text variant="body" color="body" style={{ flex: 1 }}>
                  {t('onboarding.locationBody')}
                </Text>
              </View>
              <Button
                label={t('onboarding.allowLocation')}
                icon="crosshairs-gps"
                size="lg"
                fullWidth
                variant={source === 'gps' ? 'ink' : 'primary'}
                loading={busy}
                onPress={async () => {
                  setBusy(true);
                  const ok = await enableGps();
                  setBusy(false);
                  if (ok) next();
                }}
              />
              <Text variant="eyebrow" color="vermilion" style={{ marginTop: spacing.sm }}>
                {t('onboarding.choosePlace')}
              </Text>
              <View style={styles.wrap}>
                {(Object.keys(PLACES) as PlaceKey[]).map((k) => (
                  <Chip
                    key={k}
                    label={PLACES[k].name}
                    icon="map-marker-outline"
                    selected={source === 'place' && place === k}
                    onPress={() => setPlace(k)}
                  />
                ))}
              </View>
            </View>
          </FadeInRise>
        )}

        {step === 'interests' && (
          <FadeInRise>
            <Text variant="body" color="body" style={{ marginBottom: spacing.md }}>
              {t('onboarding.interestsBody')}
            </Text>
            <View style={styles.grid}>
              {INTERESTS.map((it) => {
                const on = picked.includes(it.key);
                return (
                  <PressableScale
                    key={it.key}
                    onPress={() => {
                      haptic.tap();
                      setPicked((p) => (on ? p.filter((x) => x !== it.key) : [...p, it.key]));
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.tile, on && styles.tileOn]}>
                    <ArtFormIcon
                      slug={it.icon}
                      size={36}
                      color={on ? colors.vermilion : colors.ink}
                    />
                    <Text variant="title">{t(`interests.${it.key}`)}</Text>
                    {on && (
                      <View style={styles.tick}>
                        <Icon name="check-circle" size={22} color="vermilion" />
                      </View>
                    )}
                  </PressableScale>
                );
              })}
            </View>
          </FadeInRise>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step !== 'language' && step !== 'who' && (
          <Button
            label={t('onboarding.skip')}
            variant="ghost"
            onPress={() => {
              if (step === 'interests') setPicked([]);
              next();
            }}
          />
        )}
        <Button
          label={index === STEPS.length - 1 ? t('onboarding.start') : t('onboarding.next')}
          iconRight="arrow-right"
          size="lg"
          style={{ flex: 1 }}
          fullWidth
          disabled={step === 'who' && !intent}
          onPress={next}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  top: {
    backgroundColor: colors.ink,
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    overflow: 'hidden',
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  progress: { flexDirection: 'row', gap: 6, marginBottom: spacing.sm },
  pip: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.inkSoft },
  pipOn: { backgroundColor: colors.turmeric },
  body: { padding: spacing.lg, paddingBottom: spacing.xl },
  why: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.md,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 4 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 104,
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    justifyContent: 'center',
  },
  tileOn: { borderColor: colors.vermilion, borderWidth: 2, backgroundColor: colors.vermilionTint },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 104,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  tick: { position: 'absolute', top: 8, right: 8 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.card,
  },
});
