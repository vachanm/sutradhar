import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { colors, radius, shadow, spacing } from '@/lib/theme';

type Tone = 'card' | 'sand' | 'ink' | 'outline';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  tone?: Tone;
  padded?: boolean;
  raised?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const TONE: Record<Tone, { bg: string; border: string }> = {
  card: { bg: colors.card, border: 'transparent' },
  sand: { bg: colors.sand, border: 'transparent' },
  ink: { bg: colors.ink, border: 'transparent' },
  outline: { bg: colors.card, border: colors.hairline },
};

export function Card({
  children,
  onPress,
  tone = 'card',
  padded = true,
  raised = true,
  accessibilityLabel,
  style,
}: Props) {
  const t = TONE[tone];
  const s = [
    styles.base,
    { backgroundColor: t.bg, borderColor: t.border, padding: padded ? spacing.md : 0 },
    raised && tone === 'card' ? shadow.card : null,
    style,
  ];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={s}>
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
});
