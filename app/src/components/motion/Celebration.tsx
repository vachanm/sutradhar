import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { colors } from '@/lib/theme';

type Props = {
  /** Increase this number to play the burst again. 0 = idle. */
  trigger: number;
  count?: number;
};

const DURATION = 1100;
const PALETTE = [colors.turmeric, colors.vermilion, colors.turmeric, colors.brass];

/**
 * Brief burst of sparks in turmeric and vermilion (< 1.2s) for payment
 * success and show published. Renders nothing when reduce-motion is on.
 */
export function Celebration({ trigger, count = 22 }: Props) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(1);

  const sparks = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        // deterministic pseudo-random spread
        const r = (n: number) => (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
        const angle = (i / count) * Math.PI * 2 + r(1) * 0.5;
        return {
          dx: Math.cos(angle) * (70 + r(2) * 90),
          dy: Math.sin(angle) * (70 + r(2) * 90) - 30,
          size: 5 + r(3) * 6,
          color: PALETTE[i % PALETTE.length],
          long: i % 3 === 0,
          spin: (r(4) - 0.5) * 540,
        };
      }),
    [count],
  );

  useEffect(() => {
    if (trigger <= 0 || reduceMotion) return;
    p.set(0);
    p.set(withTiming(1, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
  }, [trigger, reduceMotion, p]);

  if (reduceMotion || trigger <= 0) return null;
  return (
    <View pointerEvents="none" style={styles.center}>
      {sparks.map((s, i) => (
        <Spark key={i} p={p} {...s} />
      ))}
    </View>
  );
}

function Spark({
  p,
  dx,
  dy,
  size,
  color,
  long,
  spin,
}: {
  p: SharedValue<number>;
  dx: number;
  dy: number;
  size: number;
  color: string;
  long: boolean;
  spin: number;
}) {
  const a = useAnimatedStyle(() => ({
    opacity: p.value >= 1 ? 0 : 1 - p.value * p.value,
    transform: [
      { translateX: dx * p.value },
      { translateY: dy * p.value + 60 * p.value * p.value },
      { rotate: `${spin * p.value}deg` },
      { scale: 1 - p.value * 0.4 },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: long ? size * 0.45 : size,
          height: long ? size * 1.8 : size,
          borderRadius: long ? 2 : size / 2,
          backgroundColor: color,
        },
        a,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
