import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArtFormIcon, KolamPattern } from '@/components/motifs';
import { colors } from '@/lib/theme';

// Each art form gets its own warm tint so the list doesn't look repetitive.
const TINTS = [colors.ink, '#3B2418', '#2E2A1A', '#33201C', '#26221E'];

type Props = { artForm: string; iconSlug?: string; style?: StyleProp<ViewStyle> };

/** Illustrated stand-in for shows without our own photos (CLAUDE.md §7.6). */
export function ArtFormPlaceholder({ artForm, iconSlug, style }: Props) {
  const tint = TINTS[[...artForm].reduce((s, c) => s + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <View style={[styles.wrap, { backgroundColor: tint }, style]} accessibilityElementsHidden>
      <KolamPattern color={colors.turmeric} opacity={0.14} size={26} />
      <View style={styles.medallion}>
        <ArtFormIcon slug={iconSlug ?? artForm} size={52} color={colors.turmeric} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  medallion: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: colors.brass,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(31,22,18,0.55)',
  },
});
