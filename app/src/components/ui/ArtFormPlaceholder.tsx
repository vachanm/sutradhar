import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArtFormIcon, KolamPattern } from '@/components/motifs';
import { colors } from '@/lib/theme';

// Deep, warm poster colours (one per art form) so cards without photos still look rich.
const TINTS = ['#7A2412', '#1F1612', '#5A2A20', '#6B4A16', '#3A2C24', '#8E3B1F'];

type Props = { artForm: string; iconSlug?: string; style?: StyleProp<ViewStyle> };

/** Illustrated stand-in for shows without our own photos (CLAUDE.md §7.6). */
export function ArtFormPlaceholder({ artForm, iconSlug, style }: Props) {
  const tint = TINTS[[...artForm].reduce((s, c) => s + c.charCodeAt(0), 0) % TINTS.length];
  const slug = iconSlug ?? artForm;
  return (
    <View style={[styles.wrap, style, { backgroundColor: tint }]} accessibilityElementsHidden>
      <KolamPattern color={colors.turmeric} opacity={0.1} size={28} />
      <View style={styles.ghost}>
        <ArtFormIcon slug={slug} size={180} color="rgba(233,162,59,0.16)" />
      </View>
      <View style={styles.center}>
        <ArtFormIcon slug={slug} size={56} color={colors.turmeric} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  center: { marginBottom: '22%' },
  ghost: { position: 'absolute', right: -40, bottom: -36, transform: [{ rotate: '-12deg' }] },
});
