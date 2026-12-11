import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { colors } from '@/lib/theme';

import { useSvgId } from './svg-id';

type Props = {
  color?: string;
  height?: number;
  /** Arches point down (e.g. hanging from the top of a ticket). */
  flip?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Repeating band of temple arches with a lamp-dot in each and small
 * spires between them, framed by two rules. Used as a section divider.
 */
export function TempleBorder({ color = colors.brass, height = 14, flip, style }: Props) {
  const id = useSvgId('temple');
  const h = height;
  const w = h * 1.6;
  const base = h - 1;
  const arch = `M ${w * 0.16} ${base} L ${w * 0.16} ${h * 0.6} Q ${w / 2} ${h * 0.02} ${w * 0.84} ${h * 0.6} L ${w * 0.84} ${base}`;
  const spireL = `M 0 ${h * 0.5} L ${w * 0.1} ${base}`;
  const spireR = `M ${w * 0.9} ${base} L ${w} ${h * 0.5}`;
  return (
    <View
      pointerEvents="none"
      style={[{ height: h, transform: flip ? [{ scaleY: -1 }] : undefined }, style]}>
      <Svg width="100%" height={h}>
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={w} height={h}>
            <Path d={arch} stroke={color} strokeWidth={1.4} fill="none" />
            <Path d={`${spireL} ${spireR}`} stroke={color} strokeWidth={1.4} fill="none" />
            <Circle cx={w / 2} cy={h * 0.66} r={h * 0.1} fill={color} />
          </Pattern>
        </Defs>
        <Rect width="100%" height={h} fill={`url(#${id})`} />
        <Line x1="0" x2="100%" y1={base + 0.3} y2={base + 0.3} stroke={color} strokeWidth={1.4} />
      </Svg>
    </View>
  );
}
