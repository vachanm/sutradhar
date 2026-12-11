import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/lib/theme';

import { Text } from './Text';

type Props = { name: string; source?: ImageSource | number; size?: number };

/** Photo or initial, in a brass ring. */
export function Avatar({ name, source, size = 56 }: Props) {
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden>
      {source ? (
        <Image
          source={source}
          style={{ width: size - 6, height: size - 6, borderRadius: (size - 6) / 2 }}
          contentFit="cover"
        />
      ) : (
        <View
          style={[
            styles.initial,
            { width: size - 6, height: size - 6, borderRadius: (size - 6) / 2 },
          ]}>
          <Text
            variant="h2"
            color="brassDark"
            style={{ fontSize: size * 0.4, lineHeight: size * 0.52 }}>
            {initial}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 2,
    borderColor: colors.brass,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  initial: { backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' },
});
