import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

const SRC = {
  mark: {
    dark: require('@/assets/brand/mark.png'),
    light: require('@/assets/brand/mark-light.png'),
    ratio: 1087 / 1103,
  },
  lockup: {
    dark: require('@/assets/brand/lockup.png'),
    light: require('@/assets/brand/lockup-light.png'),
    ratio: 3066 / 1103,
  },
  wordmark: {
    dark: require('@/assets/brand/wordmark.png'),
    light: require('@/assets/brand/wordmark-light.png'),
    ratio: 1917 / 439,
  },
} as const;

type Props = {
  /** mark = drum emblem, lockup = emblem + name, wordmark = name only. */
  kind?: keyof typeof SRC;
  /** light = for dark backgrounds and photos. */
  tone?: 'dark' | 'light';
  height: number;
  style?: StyleProp<ImageStyle>;
};

/** The Sutradhar logo (the team's design). */
export function Logo({ kind = 'lockup', tone = 'dark', height, style }: Props) {
  const s = SRC[kind];
  return (
    <Image
      source={s[tone]}
      style={[{ height, width: Math.round(height * s.ratio) }, style]}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="Sutradhar"
    />
  );
}
