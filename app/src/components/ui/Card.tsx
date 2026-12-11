import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { colors, radius, shadow, spacing } from '@/lib/theme';

type Tone = 'card' | 'sand' | 'ink';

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
  card: { bg: colors.card, border: colors.hairline },
  sand: { bg: colors.sand, border: colors.hairline },
  ink: { bg: colors.ink, border: colors.inkSoft },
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
    raised && tone !== 'ink' ? shadow.card : null,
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
  base: { borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
});
