import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Polygon, Rect } from 'react-native-svg';

import { colors } from '@/lib/theme';

type Props = { size?: number; lit?: boolean; flicker?: boolean };

const FLAME_OUTER =
  'M 50 22 C 53 32 59 40 59 48 C 59 53.5 55 56 50 56 C 45 56 41 53.5 41 48 C 41 40 47 32 50 22 Z';
const FLAME_MID =
  'M 50 31 C 52 38 56 43 56 49 C 56 52.5 53.5 55 50 55 C 46.5 55 44 52.5 44 49 C 44 43 48 38 50 31 Z';
const FLAME_CORE =
  'M 50 42 C 51 45.5 53 47.5 53 50.5 C 53 52.5 51.6 54 50 54 C 48.4 54 47 52.5 47 50.5 C 47 47.5 49 45.5 50 42 Z';

/** Deepam (oil lamp). Loading and empty states. The flame flickers gently. */
export function Lamp({ size = 96, lit = true, flicker = true }: Props) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (!lit || !flicker || reduceMotion) return;
    t.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }),
          withTiming(-0.6, { duration: 300, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.4, { duration: 260, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 340, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [lit, flicker, reduceMotion, t]);

  const flameStyle = useAnimatedStyle(() => ({
    transform: [
      { scaleY: 1 + t.value * 0.06 },
      { scaleX: 1 - t.value * 0.03 },
      { rotate: `${t.value * 2}deg` },
    ],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.85 + t.value * 0.15 }));

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden>
      {lit && (
        <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Circle cx={50} cy={42} r={24} fill={colors.turmeric} opacity={0.14} />
            <Circle cx={50} cy={44} r={15} fill={colors.turmeric} opacity={0.14} />
          </Svg>
        </Animated.View>
      )}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Path d="M 24 60 A 26 15 0 0 0 76 60 Z" fill={colors.brass} />
        <Ellipse cx={50} cy={60} rx={26} ry={3.2} fill={colors.turmeric} />
        <Ellipse cx={50} cy={60} rx={23.5} ry={1.6} fill={colors.brassDark} />
        <Polygon points="43,74 57,74 61,81 39,81" fill={colors.brass} />
        <Rect x={37} y={80} width={26} height={3} rx={1.5} fill={colors.turmeric} />
        <Rect x={49.1} y={53} width={1.8} height={5.5} rx={0.9} fill={colors.ink} />
      </Svg>
      {lit && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { transformOrigin: '50% 56%' }, flameStyle]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={FLAME_OUTER} fill={colors.vermilion} />
            <Path d={FLAME_MID} fill={colors.turmeric} />
            <Path d={FLAME_CORE} fill={colors.paper} />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}
