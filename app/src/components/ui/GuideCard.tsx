import type { ImageSource } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatINR } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';

import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  name: string;
  area: string;
  /** Language names as the customer reads them, e.g. ["English", "മലയാളം"]. */
  languages: string[];
  ratePerHour: number;
  rating?: number;
  avatar?: ImageSource | number;
  onPress?: () => void;
  onBook?: () => void;
};

export function GuideCard(p: Props) {
  const { t } = useTranslation();
  return (
    <Card onPress={p.onPress} accessibilityLabel={`${p.name}, ${p.area}`}>
      <View style={styles.row}>
        <Avatar name={p.name} source={p.avatar} size={48} />
        <View style={styles.body}>
          <Text variant="title" numberOfLines={1}>
            {p.name}
          </Text>
          <View style={styles.inline}>
            <Icon name="map-marker-outline" size={15} color="muted" />
            <Text variant="caption" color="body" numberOfLines={1}>
              {p.area}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.langs}>
        <Icon name="translate" size={16} color="brass" />
        {p.languages.map((l) => (
          <View key={l} style={styles.lang}>
            <Text variant="label" color="body">
              {l}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.footer}>
        <View style={styles.inline}>
          <Text variant="title">{formatINR(p.ratePerHour)}</Text>
          <Text variant="caption" color="muted">
            {t('guide.perHour')}
          </Text>
        </View>
        {p.rating != null ? (
          <View style={styles.inline}>
            <Icon name="star" size={16} color="turmeric" />
            <Text variant="label">{p.rating.toFixed(1)}</Text>
          </View>
        ) : null}
        {p.onBook && <Button label={t('common.book')} icon="calendar-check" onPress={p.onBook} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  body: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  langs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm + 4,
  },
  lang: {
    backgroundColor: colors.sand,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm + 4,
    paddingTop: spacing.sm + 4,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
});
