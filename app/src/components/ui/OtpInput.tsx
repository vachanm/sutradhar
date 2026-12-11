import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, radius } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Text } from './Text';

type Props = {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  autoFocus?: boolean;
  error?: boolean;
  accessibilityLabel?: string;
};

/** Six big boxes backed by one hidden input (works with SMS autofill). */
export function OtpInput({
  value,
  onChange,
  length = 6,
  autoFocus,
  error,
  accessibilityLabel,
}: Props) {
  const mode = useUIMode();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const box = mode === 'artist' ? 54 : 48;
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityRole="none">
      <View style={styles.row}>
        {Array.from({ length }, (_, i) => {
          const active = focused && i === Math.min(value.length, length - 1);
          return (
            <View
              key={i}
              style={[
                styles.box,
                { width: box, height: box + 10 },
                active && styles.active,
                error && styles.error,
              ]}>
              <Text variant="h1">{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus={autoFocus}
        maxLength={length}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  box: {
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { borderColor: colors.vermilion, borderWidth: 2 },
  error: { borderColor: colors.error },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
});
