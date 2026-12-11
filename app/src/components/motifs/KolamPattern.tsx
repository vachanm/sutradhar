import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import { colors } from '@/lib/theme';

import { useSvgId } from './svg-id';

type Props = {
  color?: string;
  opacity?: number;
  /** Size of one dot-and-loop tile (dp). */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Faint kolam texture: a dot in every cell, wrapped by a curved loop that
 * meets its neighbours at the cell edges — an endless line, as in a kolam.
 * Fills its parent; put it first inside a relatively positioned container.
 */
export function KolamPattern({ color = colors.brass, opacity = 0.18, size = 28, style }: Props) {
  const id = useSvgId('kolam');
  const s = size;
  const h = s / 2;
  const k = 0.9; // how far the loop bows toward the cell corners
  const loop =
    `M ${h} 0 Q ${s * k} ${s * (1 - k)} ${s} ${h} ` +
    `Q ${s * k} ${s * k} ${h} ${s} ` +
    `Q ${s * (1 - k)} ${s * k} 0 ${h} ` +
    `Q ${s * (1 - k)} ${s * (1 - k)} ${h} 0 Z`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={s} height={s}>
            <Path d={loop} stroke={color} strokeWidth={1} fill="none" />
            <Circle cx={h} cy={h} r={Math.max(1.2, s * 0.055)} fill={color} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} opacity={opacity} />
      </Svg>
    </View>
  );
}
