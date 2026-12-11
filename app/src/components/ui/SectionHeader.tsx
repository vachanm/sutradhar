import { StyleSheet, View } from 'react-native';

import { TempleBorder } from '@/components/motifs';
import { spacing } from '@/lib/theme';

import { Button } from './Button';
import { Text } from './Text';

type Props = {
  eyebrow?: string;
  title: string;
  action?: { label: string; onPress: () => void };
  border?: boolean;
  onDark?: boolean;
};

/** Eyebrow + Fraunces title + temple border. */
export function SectionHeader({ eyebrow, title, action, border = true, onDark }: Props) {
  return (
    <View style={styles.wrap} accessibilityRole="header">
      <View style={styles.row}>
        <View style={styles.text}>
          {eyebrow && (
            <Text variant="eyebrow" color={onDark ? 'turmeric' : 'vermilion'}>
              {eyebrow}
            </Text>
          )}
          <Text variant="h1" color={onDark ? 'paper' : 'ink'}>
            {title}
          </Text>
        </View>
        {action && (
          <Button
            label={action.label}
            onPress={action.onPress}
            variant="ghost"
            size="md"
            iconRight="chevron-right"
          />
        )}
      </View>
      {border && <TempleBorder height={12} style={{ marginTop: spacing.sm, opacity: 0.8 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
});
