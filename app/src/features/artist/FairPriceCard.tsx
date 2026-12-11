import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Icon, Skeleton, Text } from '@/components/ui';
import { formatINR } from '@/lib/format';
import { colors, spacing } from '@/lib/theme';
import type { PriceSuggestion } from '@/lib/types';

type Props = {
  suggestion?: PriceSuggestion;
  loading?: boolean;
  price?: number;
  onPick: (p: number) => void;
};

/** Explains a fair ticket price. The artist always decides. */
export function FairPriceCard({ suggestion: s, loading, price, onPick }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (loading || !s) return <Skeleton height={180} />;
  const picks = [
    { label: t('pricing.suggested'), value: s.suggested_price },
    { label: t('pricing.breakEven'), value: s.break_even_price },
    ...(s.similar_median ? [{ label: t('pricing.market'), value: s.similar_median }] : []),
  ];
  return (
    <Card>
      <View style={styles.head}>
        <Icon name="scale-balance" size={26} color="brass" />
        <Text variant="title" style={{ flex: 1 }}>
          {t('pricing.title')}
        </Text>
      </View>
      <Text variant="number" style={{ marginTop: spacing.xs }}>
        {formatINR(s.suggested_price)}
      </Text>
      <Text variant="body" color="body">
        {t('pricing.explain', {
          fill: s.expected_fill_percent,
          price: formatINR(s.break_even_price),
        })}
      </Text>
      {s.similar_count > 0 && (
        <Text variant="caption" color="body" style={{ marginTop: spacing.xs }}>
          {t('pricing.similar', {
            count: s.similar_count,
            min: formatINR(s.similar_min ?? 0),
            max: formatINR(s.similar_max ?? 0),
          })}
        </Text>
      )}
      <View style={styles.wrap}>
        {picks.map((p) => (
          <Chip
            key={p.label}
            label={`${p.label} · ${formatINR(p.value)}`}
            selected={price === p.value}
            onPress={() => onPick(p.value)}
          />
        ))}
      </View>
      <Button
        label={open ? t('pricing.hideCosts') : t('pricing.showCosts')}
        variant="ghost"
        icon={open ? 'chevron-up' : 'chevron-down'}
        onPress={() => setOpen((v) => !v)}
      />
      {open && (
        <View style={{ gap: 4 }}>
          {s.lines.map((l) => (
            <View key={l.key} style={styles.line}>
              <Text variant="body" color="body" style={{ flex: 1 }}>
                {`${t(`pricing.${l.key}`)} (${l.detail})`}
              </Text>
              <Text variant="bodyStrong">{formatINR(l.amount)}</Text>
            </View>
          ))}
          <View style={[styles.line, styles.total]}>
            <Text variant="title" style={{ flex: 1 }}>
              {t('pricing.totalCost')}
            </Text>
            <Text variant="title">{formatINR(s.total_cost)}</Text>
          </View>
        </View>
      )}
      <Text variant="caption" color="muted" style={{ marginTop: spacing.sm }}>
        {t('pricing.youDecide')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  total: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
});
