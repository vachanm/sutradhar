import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, shadow, spacing } from '@/lib/theme';

/** Primary action, full width in the thumb zone. */
export function HostButton() {
  const { t } = useTranslation();
  return (
    <View style={styles.bar}>
      <Button
        label={t('artist.hostShow')}
        icon="plus-circle"
        size="lg"
        fullWidth
        onPress={() => router.push('/host')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    padding: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    ...shadow.card,
  },
});
