import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, motion, radius, shadow, spacing } from '@/lib/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Dim and block the content behind (default). Off for map previews. */
  modal?: boolean;
  accessibilityLabel?: string;
};

const OFFSCREEN = 900;

/**
 * Sheet that slides up from the bottom; drag down or tap outside to close.
 * Render it last inside the screen so it overlays everything.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  modal = true,
  accessibilityLabel,
}: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(OFFSCREEN);
  const height = useSharedValue(OFFSCREEN);

  useEffect(() => {
    const to = visible ? 0 : height.value + 40;
    y.set(reduceMotion ? withTiming(to, { duration: 1 }) : withSpring(to, motion.spring));
  }, [visible, reduceMotion, y, height]);

  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) {
        y.set(withTiming(height.value + 40, { duration: 200 }));
        scheduleOnRN(onClose);
      } else {
        y.set(withSpring(0, motion.spring));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, Math.max(1, height.value)], [0.45, 0], 'clamp'),
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'box-none' : 'none'}>
      {modal && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
      )}
      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={(e) => {
            height.set(e.nativeEvent.layout.height);
          }}
          accessibilityViewIsModal={modal && visible}
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            shadow.raised,
            { paddingBottom: insets.bottom + spacing.md },
            sheetStyle,
          ]}>
          <View style={styles.handle} />
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: colors.ink },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.hairline,
    marginBottom: spacing.xs,
  },
});
