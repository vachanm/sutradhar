import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, spacing } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

import { Icon, type IconName } from './Icon';
import { Text, useTypeSize } from './Text';

type Props = TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  icon?: IconName;
  prefix?: string;
};

/** Big labelled input. Artist mode: 60dp tall, one type step larger. */
export function TextField({ label, hint, error, icon, prefix, style, ...rest }: Props) {
  const mode = useUIMode();
  const size = useTypeSize('body');
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label" weight="bold" color="ink">
        {label}
      </Text>
      <View
        style={[
          styles.box,
          { minHeight: mode === 'artist' ? 56 : 52 },
          focused ? { borderColor: colors.ink, backgroundColor: colors.card } : null,
          error ? { borderColor: colors.error } : null,
        ]}>
        {icon && <Icon name={icon} size={22} color="muted" />}
        {prefix && (
          <Text variant="bodyStrong" color="body">
            {prefix}
          </Text>
        )}
        <TextInput
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, { fontSize: size }, style]}
        />
      </View>
      {error ? (
        <Text variant="caption" color="error">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.sand,
    backgroundColor: colors.sand,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontFamily: 'DMSans_500Medium',
    paddingVertical: spacing.sm,
  },
});
