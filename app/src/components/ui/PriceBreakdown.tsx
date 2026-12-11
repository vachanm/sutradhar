import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatINR } from '@/lib/format';
import { colors, spacing } from '@/lib/theme';

import { Badge } from './Badge';
import { Text } from './Text';

export type PriceRow = { label: string; amount: number; hint?: string };

type Props = { rows: PriceRow[]; testMode?: boolean };

export function PriceBreakdown({ rows, testMode }: Props) {
  const { t } = useTranslation();
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <View style={styles.wrap}>
      {rows.map((r) => (
        <View key={r.label} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text variant="body" color="body">
              {r.label}
            </Text>
            {r.hint && (
              <Text variant="caption" color="muted">
                {r.hint}
              </Text>
            )}
          </View>
          <Text variant="body" color={r.amount < 0 ? 'success' : 'ink'}>
            {formatINR(r.amount)}
          </Text>
        </View>
      ))}
      <View style={styles.rule} />
      <View style={styles.row}>
        <Text variant="title" style={{ flex: 1 }}>
          {t('price.total')}
        </Text>
        <Text variant="h1">{formatINR(total)}</Text>
      </View>
      {testMode && <Badge kind="testMode" style={{ alignSelf: 'flex-end' }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rule: { height: 1, backgroundColor: colors.hairline, marginVertical: spacing.xs },
});
