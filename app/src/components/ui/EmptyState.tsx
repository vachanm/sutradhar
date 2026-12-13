import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/lib/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  title?: string;
  body?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
  /** Illustration icon (defaults to a sparkle). */
  icon?: IconName;
};

/** An icon in a soft disc, one line of warmth, one clear next step. */
export function EmptyState({ title, body, action, icon = 'creation-outline' }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.wrap}>
      <View style={styles.disc}>
        <View style={styles.inner}>
          <Icon name={icon} size={40} color="vermilion" />
        </View>
      </View>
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
  disc: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.vermilionTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  inner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
