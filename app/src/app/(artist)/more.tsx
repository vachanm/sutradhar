import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrassShield } from '@/components/motifs';
import {
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Icon,
  LanguagePicker,
  Text,
  type IconName,
} from '@/components/ui';
import { AgentHeaderButtons } from '@/features/agent/AgentHeaderButtons';
import { currentLanguage, setLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { languageInfo } from '@/lib/languages';
import { mediaSource } from '@/lib/media';
import { useMode } from '@/lib/mode';
import { useMyArtist } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';

export default function ArtistMore() {
  const { t } = useTranslation();
  const artist = useMyArtist();
  const a = artist.data;
  const signOut = useAuth((s) => s.signOut);
  const setMode = useMode((s) => s.setMode);
  const [lang, setLang] = useState(currentLanguage());
  const [langOpen, setLangOpen] = useState(false);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={{ alignItems: 'flex-end' }}>
          <AgentHeaderButtons
            readAloud={
              a
                ? t('read.more', {
                    troupe: a.troupe_name,
                    forms: a.art_forms.map((f) => f.name).join(', '),
                  })
                : undefined
            }
          />
        </View>
        <Card>
          <View style={styles.me}>
            <Avatar name={a?.troupe_name ?? '?'} source={mediaSource(a?.avatar)} size={72} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h2">{a?.troupe_name ?? ' '}</Text>
              <Text variant="body" color="body">
                {a?.name}
              </Text>
              {a?.verified ? (
                <Badge kind="verified" />
              ) : (
                <Badge kind="neutral" icon="shield-outline" label={t('artist.notVerified')} />
              )}
            </View>
          </View>
          <View style={styles.chips}>
            {(a?.art_forms ?? []).map((f) => (
              <Chip key={f.slug} label={f.name} artForm={f.icon} />
            ))}
          </View>
          {a?.rating != null && (
            <View style={styles.inline}>
              <BrassShield size={20} check={false} />
              <Text variant="bodyStrong">{`★ ${a.rating.toFixed(1)}`}</Text>
              <Text variant="caption" color="muted">
                {t('detail.reviews', { count: a.reviews })}
              </Text>
            </View>
          )}
        </Card>

        <Card padded={false}>
          <Row
            icon="translate"
            label={t('profile.language')}
            value={languageInfo(lang).native}
            onPress={() => setLangOpen(true)}
          />
          <Row
            icon="email-outline"
            label={t('inbox.title')}
            onPress={() => router.push('/inbox')}
          />
          <Row
            icon="account-group"
            label={t('earnings.split')}
            onPress={() => router.push('/troupe')}
          />
          <Row
            icon="swap-horizontal"
            label={t('artist.switchToCustomer')}
            onPress={() => {
              setMode('customer');
              router.replace('/explore');
            }}
          />
        </Card>

        <Button
          label={t('auth.signOut')}
          icon="logout"
          variant="secondary"
          size="lg"
          fullWidth
          onPress={signOut}
        />
        <Button
          label={t('profile.devTools')}
          icon="tools"
          variant="ghost"
          onPress={() => router.push('/dev/status')}
          style={{ alignSelf: 'center' }}
        />
      </ScrollView>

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

function Row({
  icon,
  label,
  value,
  onPress,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Icon name={icon} size={26} color="vermilion" />
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      {value && (
        <Text variant="bodyStrong" color="body">
          {value}
        </Text>
      )}
      <Icon name="chevron-right" size={24} color="muted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
});
