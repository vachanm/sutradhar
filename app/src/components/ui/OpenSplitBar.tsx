import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatINR } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';

import { Text } from './Text';

export type SplitSegment = { label: string; amount: number; color?: string };

type Props = { segments: SplitSegment[] };

const DEFAULTS = [colors.vermilion, colors.turmeric, colors.brass, colors.ink];

/** "Open split": where every rupee of a ticket goes. */
export function OpenSplitBar({ segments }: Props) {
  const { t } = useTranslation();
  const total = segments.reduce((s, x) => s + x.amount, 0);
  const pct = (a: number) => (total > 0 ? Math.round((a / total) * 100) : 0);
  return (
    <View style={styles.wrap}>
      <Text variant="title">{t('price.whereMoneyGoes', { amount: formatINR(total) })}</Text>
      <View style={styles.bar} accessibilityElementsHidden>
        {segments.map((s, i) => (
          <View
            key={s.label}
            style={{
              flex: Math.max(s.amount, 0.0001),
              backgroundColor: s.color ?? DEFAULTS[i % 4],
            }}
          />
        ))}
      </View>
      {segments.map((s, i) => (
        <View key={s.label} style={styles.legend}>
          <View style={[styles.swatch, { backgroundColor: s.color ?? DEFAULTS[i % 4] }]} />
          <Text variant="body" color="body" style={{ flex: 1 }}>
            {s.label}
          </Text>
          <Text variant="bodyStrong">{formatINR(s.amount)}</Text>
          <Text variant="caption" color="muted" style={styles.pct}>
            {pct(s.amount)}%
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  bar: {
    flexDirection: 'row',
    height: 14,
    borderRadius: radius.pill,
    overflow: 'hidden',
    gap: 2,
    backgroundColor: colors.paper,
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  pct: { width: 40, textAlign: 'right' },
});
