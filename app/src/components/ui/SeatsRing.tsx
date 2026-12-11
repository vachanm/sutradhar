import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';

import { colors } from '@/lib/theme';

import { Text } from './Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = { sold: number; total: number; size?: number; stroke?: number };

/** Seats sold, as a ring with the number big in the middle. */
export function SeatsRing({ sold, total, size = 132, stroke = 12 }: Props) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const target = total > 0 ? Math.min(1, sold / total) : 0;
  const p = useSharedValue(reduceMotion ? target : 0);

  useEffect(() => {
    p.set(
      reduceMotion
        ? target
        : withTiming(target, { duration: 900, easing: Easing.out(Easing.cubic) }),
    );
  }, [target, reduceMotion, p]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - p.value),
  }));

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="progressbar"
      accessibilityLabel={`${sold} ${t('show.ofTotalSold', { total })}`}
      accessibilityValue={{ min: 0, max: total, now: sold }}>
      <Svg width={size} height={size}>
        <G transform={`rotate(-90 ${c} ${c})`}>
          <Circle cx={c} cy={c} r={r} stroke={colors.sand} strokeWidth={stroke} fill="none" />
          <Circle
            cx={c}
            cy={c}
            r={r - stroke / 2 - 3}
            stroke={colors.hairline}
            strokeWidth={1}
            strokeDasharray="2 5"
            fill="none"
          />
          <AnimatedCircle
            cx={c}
            cy={c}
            r={r}
            stroke={colors.vermilion}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={animatedProps}
            fill="none"
          />
        </G>
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text variant="number" style={{ fontSize: size * 0.28, lineHeight: size * 0.32 }}>
          {sold}
        </Text>
        <Text variant="caption" color="body" align="center" style={{ maxWidth: size * 0.7 }}>
          {t('show.ofTotalSold', { total })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
