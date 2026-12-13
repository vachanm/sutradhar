import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/lib/theme';

const HOLD_MS = 700;
const FADE_MS = 350;

/**
 * Continues the native splash (same paper background + drum logo, same size) and
 * fades it out, so the themed splash also shows in Expo Go.
 */
export function SplashOverlay() {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    progress.set(withDelay(HOLD_MS, withTiming(1, { duration: reduceMotion ? 1 : FADE_MS })));
    const t = setTimeout(() => setDone(true), HOLD_MS + FADE_MS + 50);
    return () => clearTimeout(t);
  }, [progress, reduceMotion]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 + progress.value * 0.08 }],
  }));

  if (done) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, overlayStyle]}>
      <Animated.View style={markStyle}>
        <Image
          source={require('@/assets/images/splash-icon.png')}
          style={styles.mark}
          accessibilityLabel="Sutradhar"
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { width: 180, height: 183 },
});
