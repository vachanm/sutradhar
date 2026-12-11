import { StyleSheet, View } from 'react-native';

import { ArtFormIcon } from '@/components/motifs';
import { colors } from '@/lib/theme';

import { Text } from './Text';

type Props = { artForm: string; selected?: boolean; deal?: boolean; label?: string };

/**
 * Art-form glyph in a brass circle with a pointer. Static by design so
 * react-native-maps can rasterise it (use tracksViewChanges={false}).
 */
export function MapMarker({ artForm, selected, deal, label }: Props) {
  const d = selected ? 52 : 44;
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <View
        style={[
          styles.disc,
          {
            width: d,
            height: d,
            borderRadius: d / 2,
            borderColor: selected ? colors.vermilion : colors.paper,
            borderWidth: selected ? 3 : 2.5,
          },
        ]}>
        <ArtFormIcon slug={artForm} size={d * 0.55} color={colors.paper} />
        {deal && (
          <View style={styles.deal}>
            <Text variant="eyebrow" color="ink" style={styles.dealText}>
              ₹
            </Text>
          </View>
        )}
      </View>
      <View style={[styles.tail, selected && { borderTopColor: colors.vermilion }]} />
      {label && (
        <View style={styles.label}>
          <Text variant="eyebrow" color="paper" style={{ letterSpacing: 0.4 }}>
            {label}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  disc: { backgroundColor: colors.brass, alignItems: 'center', justifyContent: 'center' },
  tail: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.paper,
  },
  deal: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.turmeric,
    borderWidth: 1.5,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dealText: { fontSize: 11, lineHeight: 13, letterSpacing: 0 },
  label: {
    marginTop: 2,
    backgroundColor: colors.ink,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
});
