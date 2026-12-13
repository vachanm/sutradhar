import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { spacing } from '@/lib/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  /** Small line under the title (kept for older callers that pass an eyebrow). */
  eyebrow?: string;
  subtitle?: string;
  title: string;
  action?: { label: string; onPress: () => void };
  /** Ignored since the revamp (no ornamental borders); kept for compatibility. */
  border?: boolean;
  onDark?: boolean;
};

/** Bold section title with an optional "See all ›" on the right (booking-app style). */
export function SectionHeader({ eyebrow, subtitle, title, action, onDark }: Props) {
  const sub = subtitle ?? eyebrow;
  return (
    <View style={styles.row} accessibilityRole="header">
      <View style={styles.text}>
        <Text variant="h2" color={onDark ? 'white' : 'ink'}>
          {title}
        </Text>
        {sub ? (
          <Text variant="caption" color={onDark ? 'onDark' : 'muted'} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {action && (
        <PressableScale
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={10}
          style={styles.action}>
          <Text variant="label" weight="bold" color="vermilion">
            {action.label}
          </Text>
          <Icon name="chevron-right" size={18} color="vermilion" />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
});
