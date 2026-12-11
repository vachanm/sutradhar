import { StyleSheet, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { spacing } from '@/lib/theme';

import { IconButton } from './IconButton';
import { Text } from './Text';

type Props = {
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
};

/** Big − n + control. */
export function QtyStepper({ value, min = 1, max, onChange, label }: Props) {
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v));
    if (next !== value) haptic.tap();
    onChange(next);
  };
  return (
    <View
      style={styles.row}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }>
      <IconButton
        icon="minus"
        accessibilityLabel="−"
        variant="soft"
        size={52}
        disabled={value <= min}
        onPress={() => set(value - 1)}
      />
      <Text variant="number" style={styles.value}>
        {value}
      </Text>
      <IconButton
        icon="plus"
        accessibilityLabel="+"
        variant="ink"
        size={52}
        disabled={value >= max}
        onPress={() => set(value + 1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  value: { minWidth: 48, textAlign: 'center' },
});
