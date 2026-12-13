import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Badge, Icon, Text, type BadgeKind } from '@/components/ui';
import { formatINR } from '@/lib/format';
import { colors, radius, spacing } from '@/lib/theme';
import type { ContractPayment, PaymentReminder } from '@/lib/types';

import { formatDay } from './format';

const STATUS: Record<ContractPayment['status'], BadgeKind> = {
  created: 'warning',
  pending: 'warning',
  paid: 'success',
  failed: 'neutral',
  refunded: 'neutral',
};

/** Advance + balance with their status, then every reminder sent (CLAUDE.md §6.5). */
export function PaymentTrail({
  payments,
  reminders,
}: {
  payments: ContractPayment[];
  reminders: PaymentReminder[];
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: spacing.sm + 4 }}>
      {payments.map((p) => (
        <View key={p.id} style={styles.pay}>
          <Icon
            name={
              p.status === 'paid'
                ? 'check-circle'
                : p.type === 'advance'
                  ? 'cash-fast'
                  : 'cash-clock'
            }
            size={24}
            color={p.status === 'paid' ? 'success' : 'brassDark'}
          />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{t(`contract.${p.type}`)}</Text>
            <Text variant="caption" color="muted">
              {p.status === 'paid' && p.paid_at
                ? t('contract.paidOn', { date: formatDay(p.paid_at, t) })
                : p.due_date
                  ? t('contract.dueOn', { date: formatDay(p.due_date, t) })
                  : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text variant="title">{formatINR(p.amount)}</Text>
            <Badge kind={STATUS[p.status]} label={t(`contract.pay.${p.status}`)} />
          </View>
        </View>
      ))}
      {reminders.length > 0 && (
        <View style={styles.trail}>
          <Text variant="label" weight="bold" color="body">
            {t('contract.reminders')}
          </Text>
          {reminders.map((r, i) => (
            <View key={`${r.sent_at}-${i}`} style={styles.step}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    r.channel === 'escalation' && { backgroundColor: colors.vermilion },
                  ]}
                />
                {i < reminders.length - 1 && <View style={styles.line} />}
              </View>
              <View style={{ flex: 1, paddingBottom: spacing.sm }}>
                <Text variant="label" weight="bold">
                  {r.channel === 'escalation'
                    ? t('contract.escalated', { day: r.day_after_event })
                    : t('contract.reminderDay', { day: r.day_after_event })}
                  <Text variant="caption" color="muted">{`  ·  ${formatDay(r.sent_at, t)}`}</Text>
                </Text>
                <Text variant="caption" color="body">
                  {r.message}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
  },
  trail: { gap: spacing.sm, marginTop: spacing.xs },
  step: { flexDirection: 'row', gap: spacing.sm },
  rail: { alignItems: 'center', width: 14 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brass, marginTop: 5 },
  line: { flex: 1, width: 2, backgroundColor: colors.hairline, marginTop: 2 },
});
