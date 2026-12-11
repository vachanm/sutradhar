import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { colors, type ColorToken } from '@/lib/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type Props = { name: IconName; size?: number; color?: ColorToken };

/** Generic UI icons. Folk/art-form glyphs live in components/motifs. */
export function Icon({ name, size = 22, color = 'ink' }: Props) {
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={colors[color]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
