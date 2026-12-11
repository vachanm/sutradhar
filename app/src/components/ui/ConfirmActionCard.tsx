import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatINR } from '@/lib/format';
import { colors, radius, shadow, spacing } from '@/lib/theme';

import { Badge } from './Badge';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { ReadAloudButton, type ReadAloudState } from './ReadAloudButton';
import { Text } from './Text';

export type ConfirmRow = { label: string; value: string; icon?: IconName };

type Props = {
  title: string;
  summary?: string;
  rows?: ConfirmRow[];
  amount?: number;
  requiresOtp?: boolean;
  status?: 'waiting' | 'approved' | 'rejected';
  onYes?: () => void;
  onNo?: () => void;
  onReadAloud?: () => void;
  readAloudState?: ReadAloudState;
  busy?: boolean;
};

/**
 * The agent's approval card (CLAUDE.md §6.4). Plain-language summary, read
 * aloud, big full-width Yes / No. Nothing involving money or legal terms
 * happens without this card's Yes.
 */
export function ConfirmActionCard({
  title,
  summary,
  rows,
  amount,
  requiresOtp,
  status = 'waiting',
  onYes,
  onNo,
  onReadAloud,
  readAloudState,
  busy,
}: Props) {
  const { t } = useTranslation();
  return (
    <View style={[styles.card, shadow.card]}>
      <View style={styles.accent} />
      <View style={styles.inner}>
        <View style={styles.header}>
          <View style={styles.eyebrow}>
            <Icon name="hand-back-right-outline" size={18} color="vermilion" />
            <Text variant="eyebrow" color="vermilion">
              {t('agent.needsYourOk')}
            </Text>
          </View>
          {onReadAloud && <ReadAloudButton state={readAloudState} onPress={onReadAloud} />}
        </View>

        <Text variant="h2">{title}</Text>
        {summary && (
          <Text variant="body" color="body">
            {summary}
          </Text>
        )}

        {rows && rows.length > 0 && (
          <View style={styles.rows}>
            {rows.map((r) => (
              <View key={r.label} style={styles.row}>
                {r.icon && <Icon name={r.icon} size={20} color="brass" />}
                <Text variant="caption" color="muted" style={styles.rowLabel}>
                  {r.label}
                </Text>
                <Text variant="bodyStrong" style={styles.rowValue}>
                  {r.value}
                </Text>
              </View>
            ))}
          </View>
        )}

        {amount != null && (
          <Text variant="number" style={{ marginTop: spacing.xs }}>
            {formatINR(amount)}
          </Text>
        )}

        {requiresOtp && status === 'waiting' && (
          <View style={styles.otp}>
            <Icon name="shield-key-outline" size={18} color="brassDark" />
            <Text variant="caption" color="body">
              {t('agent.otpAfterYes')}
            </Text>
          </View>
        )}

        {status === 'waiting' ? (
          <View style={styles.actions}>
            <Button
              label={t('common.yes')}
              icon="check-bold"
              size="lg"
              fullWidth
              haptics="confirm"
              loading={busy}
              onPress={onYes}
            />
            <Button
              label={t('common.no')}
              icon="close"
              size="lg"
              variant="secondary"
              fullWidth
              disabled={busy}
              onPress={onNo}
            />
          </View>
        ) : (
          <Badge
            kind={status === 'approved' ? 'success' : 'neutral'}
            icon={status === 'approved' ? 'check-circle-outline' : 'close-circle-outline'}
            label={status === 'approved' ? t('agent.approved') : t('agent.declined')}
            style={{ marginTop: spacing.sm }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  accent: { width: 5, backgroundColor: colors.vermilion },
  inner: { flex: 1, padding: spacing.md, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rows: {
    gap: spacing.sm,
    backgroundColor: colors.paper,
    borderRadius: radius.sm,
    padding: spacing.sm + 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowLabel: { width: 84 },
  rowValue: { flex: 1 },
  otp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { gap: spacing.sm + 4, marginTop: spacing.sm },
});
