import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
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

import { FireRing } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, shadow, spacing } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon } from './Icon';
import { Text } from './Text';

export type MicState = 'idle' | 'listening' | 'thinking' | 'speaking';

type Props = {
  state: MicState;
  /** Tap to start / tap to stop. */
  onPress?: () => void;
  /** Optional hold-to-talk. */
  onPressIn?: () => void;
  onPressOut?: () => void;
  size?: number;
  showLabel?: boolean;
  disabled?: boolean;
};

/** "Talk to Sutradhar": listening → thinking → speaking, with fire rings. */
export function MicButton({
  state,
  onPress,
  onPressIn,
  onPressOut,
  size,
  showLabel = true,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const mode = useUIMode();
  const d = size ?? (mode === 'artist' ? 96 : 84);
  const label = {
    idle: t('agent.talk'),
    listening: t('agent.listening'),
    thinking: t('agent.thinking'),
    speaking: t('agent.speaking'),
  }[state];
  const bg = state === 'thinking' ? colors.ink : colors.vermilion;

  return (
    <View style={styles.wrap}>
      <View style={{ width: d, height: d }}>
        <FireRing size={d} active={state === 'listening'} spread={0.85} />
        <PressableScale
          onPress={() => {
            haptic.press();
            onPress?.();
          }}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          disabled={disabled}
          scaleTo={0.93}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={state === 'listening' ? t('agent.tapToStop') : undefined}
          accessibilityState={{ busy: state === 'thinking', disabled: !!disabled }}
          style={[
            styles.button,
            shadow.raised,
            { width: d, height: d, borderRadius: d / 2, backgroundColor: bg },
          ]}>
          <View
            style={[
              styles.innerRing,
              { width: d - 12, height: d - 12, borderRadius: (d - 12) / 2 },
            ]}
          />
          {state === 'idle' && <Icon name="microphone" size={d * 0.44} color="paper" />}
          {state === 'listening' && <Icon name="stop" size={d * 0.4} color="paper" />}
          {state === 'thinking' && <ThinkingDots />}
          {state === 'speaking' && <SoundBars height={d * 0.36} />}
        </PressableScale>
      </View>
      {showLabel && (
        <Text
          variant="bodyStrong"
          align="center"
          color={state === 'idle' ? 'ink' : 'vermilion'}
          style={{ marginTop: spacing.md }}>
          {label}
        </Text>
      )}
    </View>
  );
}

function useLoop(duration: number) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1));
    return () => cancelAnimation(t);
  }, [duration, reduceMotion, t]);
  return t;
}

function ThinkingDots() {
  const t = useLoop(1100);
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} t={t} i={i} />
      ))}
    </View>
  );
}

function Dot({ t, i }: { t: SharedValue<number>; i: number }) {
  const a = useAnimatedStyle(() => {
    const p = (t.value + 1 - i * 0.18) % 1;
    const up = p < 0.5 ? Math.sin(p * 2 * Math.PI) : 0;
    return { transform: [{ translateY: -up * 7 }], opacity: 0.55 + up * 0.45 };
  });
  return <Animated.View style={[styles.dot, a]} />;
}

function SoundBars({ height }: { height: number }) {
  const t = useLoop(900);
  return (
    <View style={[styles.bars, { height }]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Bar key={i} t={t} i={i} height={height} />
      ))}
    </View>
  );
}

function Bar({ t, i, height }: { t: SharedValue<number>; i: number; height: number }) {
  const a = useAnimatedStyle(() => {
    const v = 0.35 + 0.65 * Math.abs(Math.sin((t.value + i * 0.21) * Math.PI));
    return { height: height * v };
  });
  return <Animated.View style={[styles.bar, a]} />;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  button: { alignItems: 'center', justifyContent: 'center' },
  innerRing: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(247,240,230,0.35)' },
  dots: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turmeric },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bar: { width: 5, borderRadius: 3, backgroundColor: colors.paper },
});
