import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { haptic } from '@/lib/haptics';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { colors, radius, spacing } from '@/lib/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  value: LanguageCode;
  onChange: (code: LanguageCode) => void;
  /** Limit the list (e.g. an artist's own languages). Defaults to all. */
  options?: readonly LanguageCode[];
};

/** A letter from each script, shown large on its tile. */
const GLYPH: Record<string, string> = {
  en: 'A',
  hi: 'अ',
  bn: 'অ',
  mr: 'म',
  ta: 'அ',
  te: 'అ',
  kn: 'ಅ',
  ml: 'അ',
  gu: 'અ',
  pa: 'ਅ',
  or: 'ଅ',
};

/** Two-column grid of tiles, each language named in its own script. */
export function LanguagePicker({ value, onChange, options }: Props) {
  const list = options ? LANGUAGES.filter((l) => options.includes(l.code)) : LANGUAGES;
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {list.map((l) => {
        const selected = l.code === value;
        return (
          <PressableScale
            key={l.code}
            onPress={() => {
              haptic.tap();
              onChange(l.code);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${l.native}, ${l.english}`}
            style={[styles.tile, selected && styles.selected]}>
            <Text
              variant="display"
              color={selected ? 'vermilion' : 'hairline'}
              style={styles.glyph}>
              {GLYPH[l.code] ?? ''}
            </Text>
            <Text variant="title" numberOfLines={1}>
              {l.native}
            </Text>
            <Text variant="caption" color="muted">
              {l.english}
            </Text>
            {selected && (
              <View style={styles.tick}>
                <Icon name="check-circle" size={20} color="vermilion" />
              </View>
            )}
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 4 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 96,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  selected: {
    borderColor: colors.vermilion,
    borderWidth: 2,
    backgroundColor: colors.vermilionTint,
  },
  glyph: { position: 'absolute', top: 4, right: 12, fontSize: 34, lineHeight: 52 },
  tick: { position: 'absolute', top: 10, left: 12 },
});
