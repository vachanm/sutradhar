import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KolamPattern, Lamp } from '@/components/motifs';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Icon,
  LanguagePicker,
  OtpInput,
  Text,
  useTypeSize,
} from '@/components/ui';
import { currentLanguage, setLanguage } from '@/i18n';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMode } from '@/lib/mode';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { languageInfo } from '@/lib/languages';
import { colors, radius, spacing } from '@/lib/theme';
import type { DemoAccount } from '@/lib/types';

const ROLE_LABEL: Record<DemoAccount['role'], string> = {
  customer: 'Customer',
  artist: 'Artist',
  guide: 'Guide',
  helper: 'Kala Mitra',
};

const formatPhone = (digits: string) =>
  digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;

export default function SignIn() {
  const { t } = useTranslation();
  const requestCode = useAuth((s) => s.requestCode);
  const verifyCode = useAuth((s) => s.verifyCode);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [lang, setLang] = useState(currentLanguage());
  const inputSize = useTypeSize('h1');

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

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <KolamPattern color={colors.turmeric} opacity={0.12} size={30} />
            <View style={styles.heroTop}>
              <Lamp size={64} />
              <Chip
                label={languageInfo(lang).native}
                icon="translate"
                onPress={() => setLangOpen(true)}
              />
            </View>
            <Text variant="eyebrow" color="turmeric">
              Sutradhar
            </Text>
            <Text variant="display" color="paper">
              {t('auth.title')}
            </Text>
          </View>

          <Card>
            {step === 'phone' ? (
              <View style={styles.form}>
                <Text variant="title">{t('auth.phoneLabel')}</Text>
                <View style={styles.phoneRow}>
                  <View style={styles.prefix}>
                    <Text variant="h2">+91</Text>
                  </View>
                  <TextInput
                    value={formatPhone(digits)}
                    onChangeText={(v) => setDigits(v.replace(/\D/g, '').slice(0, 10))}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    placeholder="98765 43210"
                    placeholderTextColor={colors.muted}
                    maxLength={11}
                    returnKeyType="done"
                    onSubmitEditing={() => send()}
                    accessibilityLabel={t('auth.phoneLabel')}
                    style={[styles.phoneInput, { fontSize: inputSize }]}
                  />
                </View>
                <Text variant="caption" color="body">
                  {t('auth.phoneHint')}
                </Text>
                {error && <ErrorLine text={error} />}
                <Button
                  label={t('auth.sendCode')}
                  icon="message-text-outline"
                  size="lg"
                  fullWidth
                  loading={busy}
                  onPress={() => send()}
                />
              </View>
            ) : (
              <View style={styles.form}>
                <Text variant="title">{t('auth.codeLabel')}</Text>
                <Text variant="caption" color="body">
                  {t('auth.codeSentTo', { phone: `+91 ${formatPhone(digits)}` })}
                </Text>
                <OtpInput
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) verify(v);
                  }}
                  autoFocus
                  error={!!error}
                  accessibilityLabel={t('auth.codeLabel')}
                />
                {error && <ErrorLine text={error} />}
                <Button
                  label={t('auth.verify')}
                  icon="arrow-right"
                  size="lg"
                  fullWidth
                  loading={busy}
                  disabled={code.length !== 6}
                  onPress={() => verify()}
                />
                <Button
                  label={t('auth.changeNumber')}
                  icon="pencil-outline"
                  variant="ghost"
                  onPress={() => {
                    setStep('phone');
                    setError(null);
                  }}
                />
              </View>
            )}
          </Card>

          <Card tone="sand" raised={false}>
            <View style={styles.testRow}>
              <Badge kind="testMode" />
              <Text variant="bodyStrong">{t('auth.demoHint')}</Text>
            </View>
            {demo.data && demo.data.length > 0 && (
              <View style={styles.demoList}>
                {demo.data.map((a) => (
                  <Chip
                    key={a.phone}
                    label={`${ROLE_LABEL[a.role]} · ${a.troupe_name ?? a.name}`}
                    icon={
                      a.role === 'artist' ? 'drama-masks' : a.role === 'guide' ? 'walk' : 'account'
                    }
                    onPress={() => {
                      const d = a.phone.replace('+91', '');
                      setDigits(d);
                      send(d);
                    }}
                  />
                ))}
              </View>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheet visible={langOpen} onClose={() => setLangOpen(false)}>
        <Text variant="h2">{t('language.choose')}</Text>
        <ScrollView style={{ maxHeight: 460 }}>
          <LanguagePicker
            value={lang}
            onChange={(c) => {
              setLang(c);
              setLanguage(c);
              setLangOpen(false);
            }}
          />
        </ScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <View style={styles.error} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name="alert-circle" size={20} color="error" />
      <Text variant="body" color="error" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    overflow: 'hidden',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  form: { gap: spacing.md },
  phoneRow: { flexDirection: 'row', gap: spacing.sm },
  prefix: {
    minHeight: 60,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
    justifyContent: 'center',
  },
  phoneInput: {
    flex: 1,
    minHeight: 60,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    fontFamily: 'Fraunces_600SemiBold',
    letterSpacing: 1,
  },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  testRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  demoList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
});
