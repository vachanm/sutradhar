import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/motion';
import {
  Badge,
  BottomSheet,
  Button,
  Icon,
  IconButton,
  LanguagePicker,
  Logo,
  OtpInput,
  Scrim,
  Text,
  type IconName,
} from '@/components/ui';
import { currentLanguage, setLanguage } from '@/i18n';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { languageInfo } from '@/lib/languages';
import { mediaSource } from '@/lib/media';
import { useMode } from '@/lib/mode';
import { colors, radius, spacing } from '@/lib/theme';
import type { DemoAccount } from '@/lib/types';

const ROLE: Record<DemoAccount['role'], { label: string; icon: IconName }> = {
  customer: { label: 'Customer', icon: 'account-outline' },
  artist: { label: 'Artist', icon: 'drama-masks' },
  guide: { label: 'Guide', icon: 'walk' },
  helper: { label: 'Kala Mitra', icon: 'hand-heart-outline' },
};

const RESEND_AFTER_S = 30;

const formatPhone = (digits: string) =>
  digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;

export default function SignIn() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const requestCode = useAuth((s) => s.requestCode);
  const verifyCode = useAuth((s) => s.verifyCode);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'lang' | 'demo' | null>(null);
  const [lang, setLang] = useState(currentLanguage());
  const [focused, setFocused] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const demo = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: () => apiGet<DemoAccount[]>('/dev/demo-accounts'),
    retry: 0,
    staleTime: Infinity,
  });

  const send = async (phoneDigits = digits) => {
    setError(null);
    if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
      setError(t('auth.invalidPhone'));
      haptic.warn();
      return;
    }
    setBusy(true);
    try {
      await requestCode(`+91${phoneDigits}`);
      setCode('');
      setStep('code');
      setWait(RESEND_AFTER_S);
    } catch (e) {
      setError(friendlyError(e, t));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const profile = await verifyCode(`+91${digits}`, value);
      // Artists land on their side unless they said they're here to watch.
      const { intent, setMode } = useMode.getState();
      if (profile.artist_id && intent !== 'customer') setMode('artist');
      else if (profile.guide_id && intent !== 'customer') setMode('guide');
      else if (!profile.artist_id && intent !== 'artist') setMode('customer');
      haptic.confirm();
      router.replace('/');
    } catch (e) {
      haptic.error();
      setError(friendlyError(e, t));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const heroH = Math.round(height * (step === 'phone' ? 0.42 : 0.3));

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          bounces={false}>
          <View style={{ height: heroH }}>
            <Image
              source={mediaSource('asset:kalari-fire-rings')}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={300}
            />
            <Scrim from={0.35} to={0.9} />
            <View style={[styles.heroTop, { paddingTop: insets.top + spacing.sm }]}>
              {step === 'code' ? (
                <IconButton
                  icon="arrow-left"
                  variant="glass"
                  size={44}
                  accessibilityLabel={t('auth.changeNumber')}
                  onPress={() => {
                    setStep('phone');
                    setError(null);
                  }}
                />
              ) : (
                <View />
              )}
              <PressableScale
                onPress={() => setSheet('lang')}
                accessibilityRole="button"
                accessibilityLabel={t('language.choose')}
                style={styles.langPill}>
                <Icon name="translate" size={16} color="white" />
                <Text variant="label" weight="bold" color="white">
                  {languageInfo(lang).native}
                </Text>
                <Icon name="chevron-down" size={16} color="white" />
              </PressableScale>
            </View>
            <View style={styles.heroBottom}>
              <Logo kind="lockup" tone="light" height={step === 'phone' ? 62 : 46} />
              {step === 'phone' && (
                <Text variant="body" color="white" style={{ opacity: 0.88 }}>
                  {t('auth.tagline')}
                </Text>
              )}
            </View>
          </View>

          <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.lg }]}>
            {step === 'phone' ? (
              <View style={styles.form}>
                <View style={{ gap: spacing.xs }}>
                  <Text variant="h1">{t('auth.getStarted')}</Text>
                  <Text variant="body" color="body">
                    {t('auth.phoneHint')}
                  </Text>
                </View>

                <View
                  style={[
                    styles.phoneBox,
                    focused && styles.phoneBoxFocused,
                    error ? { borderColor: colors.error } : null,
                  ]}>
                  <View style={styles.cc}>
                    <Text variant="bodyStrong">🇮🇳</Text>
                    <Text variant="bodyStrong">+91</Text>
                  </View>
                  <View style={styles.divider} />
                  <TextInput
                    value={formatPhone(digits)}
                    onChangeText={(v) => {
                      setDigits(v.replace(/\D/g, '').slice(0, 10));
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    placeholder={t('auth.mobile')}
                    placeholderTextColor={colors.muted}
                    maxLength={11}
                    returnKeyType="done"
                    onSubmitEditing={() => send()}
                    accessibilityLabel={t('auth.phoneLabel')}
                    style={styles.phoneInput}
                  />
                </View>
                {error && <ErrorLine text={error} />}

                <Button
                  label={t('auth.sendCode')}
                  size="lg"
                  fullWidth
                  loading={busy}
                  disabled={digits.length !== 10}
                  onPress={() => send()}
                />

                <DemoRow onPress={() => setSheet('demo')} label={t('auth.demoAccounts')} />
              </View>
            ) : (
              <View style={styles.form}>
                <View style={{ gap: spacing.xs }}>
                  <Text variant="h1">{t('auth.codeLabel')}</Text>
                  <View style={styles.sentRow}>
                    <Text variant="body" color="body">
                      {t('auth.codeSentTo', { phone: `+91 ${formatPhone(digits)}` })}
                    </Text>
                    <Pressable
                      onPress={() => {
                        setStep('phone');
                        setError(null);
                      }}
                      hitSlop={10}
                      accessibilityRole="button">
                      <Text variant="body" weight="bold" color="vermilion">
                        {t('auth.edit')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <OtpInput
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (error) setError(null);
                    if (v.length === 6) verify(v);
                  }}
                  autoFocus
                  error={!!error}
                  accessibilityLabel={t('auth.codeLabel')}
                />
                {error && <ErrorLine text={error} />}
                <Button
                  label={t('auth.verify')}
                  size="lg"
                  fullWidth
                  loading={busy}
                  disabled={code.length !== 6}
                  onPress={() => verify()}
                />
                <View style={styles.resend}>
                  {wait > 0 ? (
                    <Text variant="label" color="muted">
                      {t('auth.resendIn', { s: wait })}
                    </Text>
                  ) : (
                    <Pressable onPress={() => send()} hitSlop={10} accessibilityRole="button">
                      <Text variant="label" weight="bold" color="vermilion">
                        {t('auth.resend')}
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.testLine}>
                  <Badge kind="testMode" />
                  <Text variant="label" color="body">
                    {t('auth.demoHint')}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheet visible={sheet === 'lang'} onClose={() => setSheet(null)}>
        <Text variant="h2">{t('language.choose')}</Text>
        <ScrollView style={{ maxHeight: 460 }}>
          <LanguagePicker
            value={lang}
            onChange={(c) => {
              setLang(c);
              setLanguage(c);
              setSheet(null);
            }}
          />
        </ScrollView>
      </BottomSheet>

      <BottomSheet visible={sheet === 'demo'} onClose={() => setSheet(null)}>
        <View style={styles.testLine}>
          <Badge kind="testMode" />
          <Text variant="label" color="body">
            {t('auth.demoHint')}
          </Text>
        </View>
        <Text variant="h2">{t('auth.demoAccounts')}</Text>
        <ScrollView style={{ maxHeight: 440 }}>
          {(demo.data ?? []).map((a) => (
            <PressableScale
              key={a.phone}
              scaleTo={0.98}
              onPress={() => {
                const d = a.phone.replace('+91', '');
                setDigits(d);
                setSheet(null);
                send(d);
              }}
              accessibilityRole="button"
              style={styles.demoItem}>
              <View style={styles.demoIcon}>
                <Icon name={ROLE[a.role].icon} size={20} color="ink" />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {a.troupe_name ?? a.name}
                </Text>
                <Text variant="caption" color="muted">
                  {`${ROLE[a.role].label} · +91 ${formatPhone(a.phone.replace('+91', ''))}`}
                </Text>
              </View>
              <Icon name="chevron-right" size={20} color="muted" />
            </PressableScale>
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

function DemoRow({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" style={styles.demoRow}>
      <Badge kind="testMode" />
      <Text variant="label" weight="bold" style={{ flex: 1 }}>
        {label}
      </Text>
      <Icon name="chevron-right" size={20} color="muted" />
    </PressableScale>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <View style={styles.error} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name="alert-circle" size={18} color="error" />
      <Text variant="label" color="error" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(20,12,8,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  heroBottom: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.xl + spacing.sm,
    gap: spacing.sm,
  },
  panel: {
    flex: 1,
    marginTop: -spacing.lg,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  form: { gap: spacing.lg },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.sand,
    backgroundColor: colors.sand,
    paddingHorizontal: spacing.md,
  },
  phoneBoxFocused: { borderColor: colors.ink, backgroundColor: colors.card },
  cc: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divider: { width: 1, height: 26, backgroundColor: colors.hairline, marginHorizontal: spacing.md },
  phoneInput: {
    flex: 1,
    minHeight: 56,
    color: colors.ink,
    fontFamily: 'DMSans_500Medium',
    fontSize: 18,
    letterSpacing: 0.3,
  },
  sentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  resend: { alignItems: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -spacing.sm },
  testLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderStyle: 'dashed',
  },
  demoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  demoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
