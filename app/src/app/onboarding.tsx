import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArtFormIcon } from '@/components/motifs';
import { FadeInRise, PressableScale } from '@/components/motion';
import { Button, Icon, IconButton, LanguagePicker, Logo, Text } from '@/components/ui';
import { currentLanguage, setLanguage } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { PLACES, useLocationStore, type PlaceKey } from '@/lib/location';
import { useMode } from '@/lib/mode';
import { INTERESTS, useOnboarding, type Interest } from '@/lib/onboarding';
import { colors, radius, shadow, spacing } from '@/lib/theme';

type Step = 'language' | 'who' | 'location' | 'interests';

/** First launch: language → why we use location → interests. */
export default function Onboarding() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.top}>
        <View style={styles.topRow}>
          {index > 0 ? (
            <IconButton
              icon="arrow-left"
              variant="plain"
              size={40}
              accessibilityLabel={t('common.back')}
              onPress={() => setStep(STEPS[index - 1])}
            />
          ) : (
            <Logo kind="lockup" height={34} />
          )}
          <Text variant="label" color="muted">
            {`${index + 1} / ${STEPS.length}`}
          </Text>
        </View>
        <View style={styles.progress}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.pip, i <= index && styles.pipOn]} />
          ))}
        </View>
        <Text variant="display" style={{ marginTop: spacing.md }}>
          {step === 'language'
            ? t('language.choose')
            : step === 'who'
              ? t('onboarding.whoTitle')
              : step === 'location'
                ? t('onboarding.locationTitle')
                : t('onboarding.interestsTitle')}
        </Text>
        {step === 'interests' && (
          <Text variant="body" color="body">
            {t('onboarding.interestsBody')}
          </Text>
        )}
        {step === 'location' && (
          <Text variant="body" color="body">
            {t('onboarding.locationBody')}
          </Text>
        )}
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
                    <View style={[styles.iconDisc, on && { backgroundColor: colors.vermilion }]}>
                      <Icon name={o.icon} size={28} color={on ? 'white' : 'ink'} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="title">{t(o.title)}</Text>
                      <Text variant="caption" color="body">
                        {t(o.body)}
                      </Text>
                    </View>
                    <Radio on={on} />
                  </PressableScale>
                </FadeInRise>
              );
            })}
          </View>
        )}

        {step === 'location' && (
          <FadeInRise>
            <View style={{ gap: spacing.md }}>
              <View style={styles.pinArt}>
                <View style={styles.pinDisc}>
                  <Icon name="map-marker-radius" size={44} color="vermilion" />
                </View>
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
              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text variant="label" color="muted">
                  {t('onboarding.choosePlace')}
                </Text>
                <View style={styles.orLine} />
              </View>
              <View style={styles.list}>
                {(Object.keys(PLACES) as PlaceKey[]).map((k, i) => {
                  const on = source === 'place' && place === k;
                  return (
                    <PressableScale
                      key={k}
                      scaleTo={0.98}
                      onPress={() => {
                        haptic.tap();
                        setPlace(k);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={[styles.placeRow, i > 0 && styles.placeDivider]}>
                      <Icon name="map-marker-outline" size={22} color={on ? 'vermilion' : 'body'} />
                      <Text variant="bodyStrong" style={{ flex: 1 }}>
                        {PLACES[k].name}
                      </Text>
                      <Radio on={on} />
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          </FadeInRise>
        )}

        {step === 'interests' && (
          <FadeInRise>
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
                    <View style={[styles.iconDisc, on && { backgroundColor: colors.vermilion }]}>
                      <ArtFormIcon
                        slug={it.icon}
                        size={28}
                        color={on ? colors.white : colors.ink}
                      />
                    </View>
                    <Text variant="title">{t(`interests.${it.key}`)}</Text>
                    {on && (
                      <View style={styles.tick}>
                        <Icon name="check-circle" size={22} color="ink" />
                      </View>
                    )}
                  </PressableScale>
                );
              })}
            </View>
          </FadeInRise>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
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

function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, on && styles.radioOn]}>
      {on && <View style={styles.radioDot} />}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  top: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  progress: { flexDirection: 'row', gap: 6, marginTop: spacing.sm },
  pip: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.sand },
  pipOn: { backgroundColor: colors.vermilion },
  body: { padding: spacing.lg, paddingBottom: spacing.xl },
  pinArt: { alignItems: 'center', paddingVertical: spacing.md },
  pinDisc: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.vermilionTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  orLine: { flex: 1, height: 1, backgroundColor: colors.hairline },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.hairline },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 58,
    paddingHorizontal: spacing.md,
  },
  placeDivider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 4 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 120,
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    justifyContent: 'center',
  },
  tileOn: { borderColor: colors.ink, borderWidth: 2, backgroundColor: colors.paper },
  iconDisc: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 96,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  tick: { position: 'absolute', top: 10, right: 10 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.vermilion },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.vermilion },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.card,
    ...shadow.bar,
  },
});
