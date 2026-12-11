import { StyleSheet, View } from 'react-native';

import { ArtFormIcon } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing } from '@/lib/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  artForm?: string;
};

/** Filter chip. Selected = ink fill + tick (not colour alone). */
export function Chip({ label, selected, onPress, icon, artForm }: Props) {
  const fg = selected ? 'paper' : 'ink';
  return (
    <PressableScale
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={4}
      style={[
        styles.base,
        selected
          ? { backgroundColor: colors.ink, borderColor: colors.ink }
          : { backgroundColor: colors.card, borderColor: colors.hairline },
      ]}>
      <View style={styles.row}>
        {selected ? (
          <Icon name="check" size={16} color="turmeric" />
        ) : artForm ? (
          <ArtFormIcon slug={artForm} size={18} color={colors.ink} />
        ) : (
          icon && <Icon name={icon} size={16} color={fg} />
        )}
        <Text variant="label" color={fg} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
