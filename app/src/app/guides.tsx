import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInRise } from '@/components/motion';
import { Chip, EmptyState, GuideCard, Icon, IconButton, Skeleton, Text } from '@/components/ui';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { useSearchPoint } from '@/lib/location';
import { useGuides } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';

const langName = (c: string) => LANGUAGES.find((l) => l.code === c)?.native ?? c;

/** Local guides by the language they speak and the area they cover (CLAUDE.md §5.1). */
export default function Guides() {
  const { t } = useTranslation();
  const at = useSearchPoint();
  const [lang, setLang] = useState<LanguageCode | undefined>();
  const [area, setArea] = useState('');
  const guides = useGuides({ lat: at.lat, lng: at.lng, radius_km: 200, language: lang });
  const list = (guides.data ?? []).filter(
    (g) => !area.trim() || g.areas.some((a) => a.toLowerCase().includes(area.trim().toLowerCase())),
  );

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
          {t('explore.guides')}
        </Text>
      </View>
      <View style={styles.filters}>
        <View style={styles.search}>
          <Icon name="map-marker-outline" size={20} color="body" />
          <TextInput
            value={area}
            onChangeText={setArea}
            placeholder={t('guides.area')}
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
        </View>
        <Text variant="label" weight="bold" color="body">
          {t('guides.speaks')}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm }}>
          <Chip label={t('explore.all')} selected={!lang} onPress={() => setLang(undefined)} />
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.native}
              selected={lang === l.code}
              onPress={() => setLang(l.code)}
            />
          ))}
        </ScrollView>
      </View>
      {guides.isLoading ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton height={150} />
          <Skeleton height={150} />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(g) => g.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState icon="walk" title={t('guides.none')} body={t('guides.noneBody')} />
          }
          renderItem={({ item: g, index }) => (
            <FadeInRise index={Math.min(index, 6)}>
              <GuideCard
                name={g.name}
                area={[
                  g.areas.join(', '),
                  g.distance_km != null ? t('show.km', { km: g.distance_km }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                languages={g.languages.map(langName)}
                ratePerHour={g.rate_hour}
                onPress={() => router.push(`/guide/${g.id}`)}
                onBook={() => router.push(`/guide/${g.id}`)}
              />
            </FadeInRise>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.card,
  },
  filters: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
  },
  input: {
    flex: 1,
    minHeight: 46,
    fontSize: 16,
    color: colors.ink,
    fontFamily: 'DMSans_500Medium',
  },
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 },
});
