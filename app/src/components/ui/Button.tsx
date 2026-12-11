import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'ink' | 'ghostOnDark';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** 'lg' is the default in artist mode (60dp). */
  size?: 'md' | 'lg';
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  haptics?: 'press' | 'confirm' | false;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

const LOOK: Record<ButtonVariant, { bg: string; border: string; fg: ColorToken }> = {
  primary: { bg: colors.vermilion, border: colors.vermilion, fg: 'paper' },
  secondary: { bg: 'transparent', border: colors.ink, fg: 'ink' },
  ghost: { bg: 'transparent', border: 'transparent', fg: 'vermilion' },
  ink: { bg: colors.ink, border: colors.ink, fg: 'paper' },
  ghostOnDark: { bg: 'transparent', border: 'transparent', fg: 'turmeric' },
};

/** Icon + 1–3 word label. Primary actions go full-width at the bottom. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size,
  icon,
  iconRight,
  loading,
  disabled,
  fullWidth,
  haptics = 'press',
  accessibilityLabel,
  accessibilityHint,
  style,
}: Props) {
  const mode = useUIMode();
  const s = size ?? (mode === 'artist' ? 'lg' : 'md');
  const look = LOOK[variant];
  const height = s === 'lg' ? 60 : 52;
  const iconSize = s === 'lg' ? 26 : 22;
  const inactive = disabled || loading;

  return (
    <PressableScale
      onPress={() => {
        if (inactive) return;
        if (haptics) haptic[haptics]();
        onPress?.();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      hitSlop={6}
      style={[
        styles.base,
        {
          minHeight: height,
          backgroundColor: look.bg,
          borderColor: look.border,
          paddingHorizontal:
            variant === 'ghost' || variant === 'ghostOnDark' ? spacing.sm : spacing.lg,
          opacity: disabled ? 0.45 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors[look.fg]} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={iconSize} color={look.fg} />}
          <Text variant={s === 'lg' ? 'title' : 'bodyStrong'} color={look.fg} numberOfLines={1}>
            {label}
          </Text>
          {iconRight && <Icon name={iconRight} size={iconSize} color={look.fg} />}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
