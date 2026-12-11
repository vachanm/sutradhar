import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/lib/theme';

type Props = { size?: number; check?: boolean };

/**
 * Round studded brass shield (a nod to the Kalaripayattu shield) — our
 * Verified mark. With `check`, the boss carries a tick.
 */
export function BrassShield({ size = 24, check = true }: Props) {
  const studs = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: 24 + Math.cos(a) * 19.2, y: 24 + Math.sin(a) * 19.2 };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Circle cx={24} cy={24} r={23} fill={colors.brass} />
      <Circle cx={24} cy={24} r={21.6} fill="none" stroke={colors.brassDark} strokeWidth={1.2} />
      <G>
        {studs.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={1.7} fill={colors.turmeric} />
        ))}
      </G>
      <Circle cx={24} cy={24} r={15.5} fill="none" stroke={colors.turmeric} strokeWidth={1.4} />
      <Circle cx={24} cy={24} r={12} fill={colors.brassDark} />
      {check ? (
        <Path
          d="M 18 24.5 L 22.3 28.8 L 30.5 19.8"
          stroke={colors.paper}
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : (
        <Circle cx={24} cy={24} r={5} fill={colors.turmeric} />
      )}
    </Svg>
  );
}
