import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Chip, Text } from '@/components/ui';
import { formatINR } from '@/lib/format';
import { LANGUAGES } from '@/lib/languages';
import { useArtForms } from '@/lib/queries';
import { spacing } from '@/lib/theme';

import { DEFAULT_FILTERS, nextDays, type ExploreFilters } from './filters';

type Props = {
  visible: boolean;
  value: ExploreFilters;
  onApply: (f: ExploreFilters) => void;
  onClose: () => void;
};

const DISTANCES = [5, 25, 100];
const PRICES = [300, 500];

export function FiltersSheet(props: Props) {
  // Remount the body each time it opens so the draft starts from the applied filters.
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose}>
      {props.visible && <FiltersBody {...props} />}
    </BottomSheet>
  );
}

function FiltersBody({ value, onApply }: Props) {
  const { t } = useTranslation();
  const [f, setF] = useState<ExploreFilters>(value);
  const artForms = useArtForms();
  const days = t('time.days', { returnObjects: true }) as string[];
  const months = t('time.months', { returnObjects: true }) as string[];
  const patch = (p: Partial<ExploreFilters>) => setF((x) => ({ ...x, ...p }));

  return (
    <>
      <View style={styles.head}>
        <Text variant="h2">{t('filters.title')}</Text>
        <Button label={t('filters.reset')} variant="ghost" onPress={() => setF(DEFAULT_FILTERS)} />
      </View>
      <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: spacing.lg }}>
        <Group title={t('filters.when')}>
          <Chip
            label={t('filters.anyDay')}
            selected={f.when === 'any'}
            onPress={() => patch({ when: 'any' })}
          />
          <Chip
            label={t('show.tonight')}
            icon="weather-night"
            selected={f.when === 'tonight'}
            onPress={() => patch({ when: 'tonight' })}
          />
          <Chip
            label={t('show.tomorrow')}
            selected={f.when === 'tomorrow'}
            onPress={() => patch({ when: 'tomorrow' })}
          />
          <Chip
            label={t('filters.weekend')}
            icon="calendar-weekend"
            selected={f.when === 'weekend'}
            onPress={() => patch({ when: 'weekend' })}
          />
        </Group>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm }}>
          {nextDays(7).map((d) => (
            <Chip
              key={d.iso}
              label={`${days[d.dow]} ${d.day} ${months[d.month]}`}
              selected={f.when === 'date' && f.on === d.iso}
              onPress={() => patch({ when: 'date', on: d.iso })}
            />
          ))}
        </ScrollView>

        <Group title={t('filters.artForm')}>
          {(artForms.data ?? [])
            .filter((a) => a.upcoming_shows > 0)
            .map((a) => (
              <Chip
                key={a.slug}
                label={a.name}
                artForm={a.icon}
                selected={f.artForm === a.slug}
                onPress={() => patch({ artForm: f.artForm === a.slug ? undefined : a.slug })}
              />
            ))}
        </Group>

        <Group title={t('filters.distance')}>
          {DISTANCES.map((km) => (
            <Chip
              key={km}
              label={t('show.km', { km })}
              selected={f.radiusKm === km}
              onPress={() => patch({ radiusKm: f.radiusKm === km ? undefined : km })}
            />
          ))}
          <Chip
            label={t('filters.anyDistance')}
            selected={f.radiusKm == null}
            onPress={() => patch({ radiusKm: undefined })}
          />
        </Group>

        <Group title={t('filters.price')}>
          {PRICES.map((p) => (
            <Chip
              key={p}
              label={t('filters.under', { amount: formatINR(p) })}
              selected={f.maxPrice === p}
              onPress={() => patch({ maxPrice: f.maxPrice === p ? undefined : p })}
            />
          ))}
          <Chip
            label={t('filters.anyPrice')}
            selected={f.maxPrice == null}
            onPress={() => patch({ maxPrice: undefined })}
          />
        </Group>

        <Group title={t('filters.storyLanguage')}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.native}
              selected={f.storyLanguage === l.code}
              onPress={() =>
                patch({ storyLanguage: f.storyLanguage === l.code ? undefined : l.code })
              }
            />
          ))}
        </Group>

        <Group title={t('filters.family')}>
          <Chip
            label={t('filters.family')}
            icon="human-male-child"
            selected={f.family}
            onPress={() => patch({ family: !f.family })}
          />
        </Group>
      </ScrollView>
      <Button
        label={t('filters.apply')}
        icon="check"
        size="lg"
        fullWidth
        onPress={() => onApply(f)}
      />
    </>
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
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
