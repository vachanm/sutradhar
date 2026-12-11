import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Lamp } from '@/components/motifs';
import { spacing } from '@/lib/theme';

import { Button } from './Button';
import type { IconName } from './Icon';
import { Text } from './Text';

type Props = {
  title?: string;
  body?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
};

/** A lit lamp, one line of warmth, one clear next step. */
export function EmptyState({ title, body, action }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap}>
      <Lamp size={104} />
      <Text variant="h2" align="center">
        {title ?? t('empty.title')}
      </Text>
      <Text variant="body" color="body" align="center">
        {body ?? t('empty.body')}
      </Text>
      {action && (
        <Button
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          style={{ alignSelf: 'center', marginTop: spacing.sm }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
});
