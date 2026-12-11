import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, radius } from '@/lib/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Option<T extends string> = { value: T; label: string; icon?: IconName };

/** Two or three mutually exclusive options (e.g. List ⇄ Map). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onPress={() => {
              if (!on) haptic.tap();
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.item, on && styles.on]}>
            {o.icon && <Icon name={o.icon} size={18} color={on ? 'paper' : 'ink'} />}
            <Text variant="label" color={on ? 'paper' : 'ink'}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: colors.sand,
    borderRadius: radius.pill,
    padding: 3,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  on: { backgroundColor: colors.ink },
});
