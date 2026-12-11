import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/lib/theme';

type Props = { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> };

/** Cards rise and fade in on first mount, staggered 60ms by index (CLAUDE.md §7.5). */
export function FadeInRise({ index = 0, children, style }: Props) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    p.set(
      withDelay(
        Math.min(index, 8) * motion.stagger,
        withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [index, p, reduceMotion]);

  const a = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 14 }],
  }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}
