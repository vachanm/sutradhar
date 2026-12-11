import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { colors } from '@/lib/theme';

type Props = { size: number; active: boolean; rings?: number; spread?: number };

const RING_COLORS = [colors.vermilion, colors.turmeric, colors.vermilion, colors.turmeric];

/**
 * Concentric rings pulsing outward like the fire rings in a Kalaripayattu
 * show. Used behind the mic button while listening.
 */
export function FireRing({ size, active, rings = 3, spread = 0.75 }: Props) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (active && !reduceMotion) {
      t.set(0);
      t.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.linear }), -1));
    } else {
      cancelAnimation(t);
      t.set(0);
    }
  }, [active, reduceMotion, t]);

  if (!active) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 },
      ]}>
      {Array.from({ length: rings }, (_, i) => (
        <Ring
          key={i}
          t={t}
          offset={i / rings}
          size={size}
          spread={spread}
          color={RING_COLORS[i % RING_COLORS.length]}
          staticRing={reduceMotion}
        />
      ))}
    </View>
  );
}

function Ring({
  t,
  offset,
  size,
  spread,
  color,
  staticRing,
}: {
  t: SharedValue<number>;
  offset: number;
  size: number;
  spread: number;
  color: string;
  staticRing: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (staticRing)
      return { opacity: 0.5 - offset * 0.3, transform: [{ scale: 1 + offset * spread }] };
    const p = (t.value + offset) % 1;
    return {
      opacity: (1 - p) * 0.75,
      transform: [{ scale: 1 + p * spread }],
      borderWidth: 2 + (1 - p) * 3,
    };
  });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: size / 2, borderColor: color, borderWidth: 3 },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: '50%', top: '50%' },
});
