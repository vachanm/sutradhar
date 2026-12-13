import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { BottomSheet, Button, Icon, Text, TextField, useToast } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing } from '@/lib/theme';

const REASONS = ['scam', 'did_not_happen', 'wrong_info', 'unsafe', 'other'] as const;

/** Report a scam / fake show. Three different reports hide it until it is checked. */
export function ReportSheet({
  showId,
  visible,
  onClose,
}: {
  showId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await apiPost(`/shows/${showId}/report`, { reason, details: details.trim() || undefined });
      haptic.confirm();
      toast.show({ message: t('report.thanks'), icon: 'shield-check' });
      setReason(null);
      setDetails('');
      onClose();
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.head}>
        <Icon name="flag" size={24} color="error" />
        <Text variant="h2" style={{ flex: 1 }}>
          {t('report.title')}
        </Text>
      </View>
      <Text variant="body" color="body">
        {t('report.body')}
      </Text>
      <View style={{ gap: spacing.sm }}>
        {REASONS.map((r) => {
          const on = reason === r;
          return (
            <PressableScale
              key={r}
              onPress={() => setReason(r)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.reason, on && styles.on]}>
              <Text variant="bodyStrong" style={{ flex: 1 }}>
                {t(`report.reasons.${r}`)}
              </Text>
              <Icon
                name={on ? 'radiobox-marked' : 'radiobox-blank'}
                size={22}
                color={on ? 'vermilion' : 'muted'}
              />
            </PressableScale>
          );
        })}
      </View>
      <TextField
        label={t('report.details')}
        value={details}
        onChangeText={setDetails}
        multiline
        placeholder={t('report.detailsHint')}
        maxLength={1000}
      />
      <Button
        label={t('report.send')}
        size="lg"
        fullWidth
        loading={busy}
        disabled={!reason}
        onPress={send}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
  },
  on: { borderColor: colors.vermilion, backgroundColor: colors.vermilionTint },
});
