import { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius as R, spacing } from '@/lib/theme';

type Props = {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** Warm shimmer placeholder. A single moving band — cheap on low-end phones. */
export function Skeleton({ width = '100%', height = 16, radius = R.sm, style }: Props) {
  const reduceMotion = useReducedMotion();
  const [w, setW] = useState(0);
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || w === 0) return;
    t.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1));
  }, [reduceMotion, w, t]);

  const band = useAnimatedStyle(() => ({
    transform: [{ translateX: -w * 0.6 + t.value * w * 1.6 }],
  }));

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.base, { width, height, borderRadius: radius }, style]}
      accessibilityElementsHidden>
      {!reduceMotion && w > 0 && <Animated.View style={[styles.band, { width: w * 0.45 }, band]} />}
    </View>
  );
}

/** Placeholder shaped like an EventCard. */
export function SkeletonEventCard() {
  return (
    <View style={styles.card}>
      <Skeleton height={180} radius={0} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <Skeleton width="80%" height={22} />
        <Skeleton width="50%" />
        <Skeleton width="65%" />
        <Skeleton width="35%" height={24} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.sand, overflow: 'hidden' },
  band: {
    ...StyleSheet.absoluteFill,
    right: undefined,
    backgroundColor: colors.card,
    opacity: 0.7,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
});
