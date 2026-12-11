import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { colors, touch } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon } from './Icon';

export type ReadAloudState = 'idle' | 'loading' | 'playing';

type Props = { state?: ReadAloudState; onPress?: () => void; onDark?: boolean };

/** Speaker button in every artist header; reads the screen aloud (Phase 5 wires TTS). */
export function ReadAloudButton({ state = 'idle', onPress, onDark }: Props) {
  const { t } = useTranslation();
  const mode = useUIMode();
  const s = mode === 'artist' ? touch.artist : touch.min;
  const playing = state === 'playing';
  const fg = playing ? 'paper' : onDark ? 'paper' : 'ink';
  return (
    <PressableScale
      onPress={() => {
        haptic.press();
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={playing ? t('agent.stopReading') : t('agent.readAloud')}
      accessibilityState={{ busy: state === 'loading' }}
      hitSlop={8}
      scaleTo={0.92}
      style={[
        styles.base,
        {
          width: s,
          height: s,
          borderRadius: s / 2,
          backgroundColor: playing
            ? colors.vermilion
            : onDark
              ? 'rgba(247,240,230,0.12)'
              : colors.sand,
        },
      ]}>
      {state === 'loading' ? (
        <ActivityIndicator color={onDark ? colors.paper : colors.ink} />
      ) : (
        <View>
          <Icon name={playing ? 'stop' : 'volume-high'} size={Math.round(s * 0.46)} color={fg} />
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
});
