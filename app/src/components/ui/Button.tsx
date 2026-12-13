import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'ink'
  | 'ghostOnDark'
  | 'light';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** 'lg' is the default in artist mode (56dp). */
  size?: 'sm' | 'md' | 'lg';
  /** Leading icon. Shown in artist mode (icon + short word, CLAUDE.md §4.5); in customer mode only with `showIcon`. */
  icon?: IconName;
  showIcon?: boolean;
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
  primary: { bg: colors.vermilion, border: colors.vermilion, fg: 'white' },
  secondary: { bg: colors.sand, border: colors.sand, fg: 'ink' },
  outline: { bg: colors.card, border: colors.ink, fg: 'ink' },
  ghost: { bg: 'transparent', border: 'transparent', fg: 'vermilion' },
  ink: { bg: colors.ink, border: colors.ink, fg: 'white' },
  ghostOnDark: { bg: 'transparent', border: 'transparent', fg: 'turmeric' },
  light: { bg: colors.card, border: colors.card, fg: 'ink' },
};

const HEIGHT = { sm: 40, md: 50, lg: 56 } as const;

/** Clean, solid booking-app buttons. Primary actions sit full-width at the bottom. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size,
  icon,
  showIcon,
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
  const textOnly = variant === 'ghost' || variant === 'ghostOnDark';
  const iconSize = s === 'sm' ? 16 : 20;
  const inactive = disabled || loading;
  const lead = icon && (mode === 'artist' || showIcon) ? icon : undefined;

  return (
    <PressableScale
      onPress={() => {
        if (inactive) return;
        if (haptics) haptic[haptics]();
        onPress?.();
      }}
      disabled={inactive}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      hitSlop={6}
      style={[
        styles.base,
        {
          minHeight: textOnly ? Math.min(HEIGHT[s], 44) : HEIGHT[s],
          borderRadius: s === 'sm' ? radius.sm : radius.md,
          backgroundColor: disabled && !textOnly ? colors.hairline : look.bg,
          borderColor: disabled && !textOnly ? colors.hairline : look.border,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          paddingHorizontal: textOnly ? spacing.xs : s === 'sm' ? spacing.md : spacing.lg,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors[look.fg]} />
      ) : (
        <View style={styles.row}>
          {lead && <Icon name={lead} size={iconSize} color={disabled ? 'muted' : look.fg} />}
          <Text
            variant={s === 'sm' ? 'label' : 'bodyStrong'}
            weight="bold"
            color={disabled && !textOnly ? 'muted' : look.fg}
            numberOfLines={1}>
            {label}
          </Text>
          {iconRight && (
            <Icon name={iconRight} size={iconSize} color={disabled ? 'muted' : look.fg} />
          )}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
