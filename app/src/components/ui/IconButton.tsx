import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, shadow, touch, type ColorToken } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon, type IconName } from './Icon';

type Variant = 'plain' | 'soft' | 'ink' | 'primary' | 'onDark' | 'glass' | 'surface';

const LOOK: Record<Variant, { bg: string; fg: ColorToken; border?: string; raised?: boolean }> = {
  plain: { bg: 'transparent', fg: 'ink' },
  soft: { bg: colors.sand, fg: 'ink' },
  ink: { bg: colors.ink, fg: 'white' },
  primary: { bg: colors.vermilion, fg: 'white' },
  onDark: { bg: 'rgba(255,255,255,0.12)', fg: 'white', border: 'rgba(255,255,255,0.18)' },
  /** On photos: dark translucent disc. */
  glass: { bg: 'rgba(20,12,8,0.45)', fg: 'white' },
  /** White disc with a soft shadow (map / floating). */
  surface: { bg: colors.card, fg: 'ink', raised: true },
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
        look.raised ? shadow.card : null,
        style,
      ]}>
      <Icon name={icon} size={Math.round(s * 0.46)} color={look.fg} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
