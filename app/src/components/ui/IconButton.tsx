import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, touch, type ColorToken } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon, type IconName } from './Icon';

type Variant = 'plain' | 'soft' | 'ink' | 'primary' | 'onDark';

const LOOK: Record<Variant, { bg: string; fg: ColorToken; border?: string }> = {
  plain: { bg: 'transparent', fg: 'ink' },
  soft: { bg: colors.sand, fg: 'ink' },
  ink: { bg: colors.ink, fg: 'paper' },
  primary: { bg: colors.vermilion, fg: 'paper' },
  onDark: { bg: 'rgba(247,240,230,0.12)', fg: 'paper', border: 'rgba(247,240,230,0.25)' },
};

type Props = {
  icon: IconName;
  /** Required: icon-only buttons must be named for screen readers. */
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: Variant;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'soft',
  size,
  disabled,
  style,
}: Props) {
  const mode = useUIMode();
  const s = size ?? (mode === 'artist' ? touch.artist : touch.min);
  const look = LOOK[variant];
  return (
    <PressableScale
      onPress={() => {
        haptic.press();
        onPress?.();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      scaleTo={0.92}
      style={[
        styles.base,
        {
          width: s,
          height: s,
          borderRadius: s / 2,
          backgroundColor: look.bg,
          borderColor: look.border ?? 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}>
      <Icon name={icon} size={Math.round(s * 0.48)} color={look.fg} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
