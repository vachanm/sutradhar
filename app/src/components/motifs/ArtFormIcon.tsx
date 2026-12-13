import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { colors } from '@/lib/theme';

export type ArtFormSlug =
  | 'kalaripayattu'
  | 'kathakali'
  | 'mohiniyattam'
  | 'yakshagana'
  | 'dollu-kunitha'
  | 'craft'
  | 'music'
  | 'walk'
  | 'brush'
  | 'puppet'
  | 'theatre';

type Props = { slug: ArtFormSlug | string; size?: number; color?: string };

/** Simple original line glyphs for art forms (map markers, chips, cards). */
export function ArtFormIcon({ slug, size = 24, color = colors.ink }: Props) {
  const stroke = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G>{glyph(slug, stroke, color)}</G>
    </Svg>
  );
}

function glyph(slug: string, s: object, color: string) {
  switch (slug) {
    case 'kalaripayattu': // round shield + sword
      return (
        <>
          <Path d="M 11.5 12.5 L 20.5 3.5 M 10 11 L 13 14 M 19 3.5 L 20.5 3.5 L 20.5 5" {...s} />
          <Circle cx={8.5} cy={15.5} r={5.2} {...s} />
          <Circle cx={8.5} cy={15.5} r={1.3} fill={color} />
        </>
      );
    case 'kathakali': // crown halo + face
      return (
        <>
          <Path d="M 3.5 14 A 8.5 8.5 0 0 1 20.5 14" {...s} />
          <Path d="M 6.5 13.5 A 5.5 5.5 0 0 1 17.5 13.5" {...s} />
          <Ellipse cx={12} cy={16.5} rx={4} ry={4.5} {...s} />
          <Path d="M 10 16 L 11 16 M 13 16 L 14 16 M 10.5 18.8 Q 12 19.8 13.5 18.8" {...s} />
        </>
      );
    case 'mohiniyattam': // anklet with bells
      return (
        <>
          <Path d="M 3.5 8 Q 12 14 20.5 8" {...s} />
          {[
            [6, 12.6],
            [10, 14.6],
            [14, 14.6],
            [18, 12.6],
          ].map(([x, y]) => (
            <Circle key={x} cx={x} cy={y} r={1.7} {...s} />
          ))}
        </>
      );
    case 'yakshagana': // tall tiered crown
      return (
        <Path
          d="M 6 20.5 L 18 20.5 L 16 13 L 8 13 Z M 8 13 L 10 7.5 L 14 7.5 L 16 13 M 10 7.5 L 12 3 L 14 7.5 M 12 15.5 L 12 18"
          {...s}
        />
      );
    case 'dollu-kunitha': // barrel drum with straps
      return (
        <>
          <Ellipse cx={12} cy={6.5} rx={6.5} ry={2.2} {...s} />
          <Path d="M 5.5 6.5 Q 4.5 12 5.5 17.5 Q 12 20.5 18.5 17.5 Q 19.5 12 18.5 6.5" {...s} />
          <Path d="M 6 8.5 L 9 18.6 L 12 8.7 L 15 18.6 L 18 8.5" {...s} />
        </>
      );
    case 'craft': // spinning top (wooden toys)
      return (
        <>
          <Path d="M 12 2.5 L 12 6" {...s} />
          <Path d="M 5.5 9 Q 12 3.5 18.5 9 Q 15.5 15.5 12 21 Q 8.5 15.5 5.5 9 Z" {...s} />
          <Path d="M 7 11.2 Q 12 13.6 17 11.2" {...s} />
        </>
      );
    case 'music':
      return (
        <>
          <Path d="M 9 18 L 9 6 L 18.5 4 L 18.5 16" {...s} />
          <Circle cx={6.8} cy={18} r={2.3} {...s} />
          <Circle cx={16.3} cy={16} r={2.3} {...s} />
        </>
      );
    case 'walk': // footprints
      return (
        <>
          <Ellipse cx={8} cy={15.5} rx={2.6} ry={3.8} {...s} />
          <Ellipse cx={16} cy={8.5} rx={2.6} ry={3.8} {...s} />
          <Circle cx={8} cy={10} r={0.9} fill={color} />
          <Circle cx={16} cy={3.2} r={0.9} fill={color} />
        </>
      );
    case 'brush': // paintbrush over a small canvas stroke
      return (
        <>
          <Path d="M 19.5 3.5 L 11 12" {...s} />
          <Path
            d="M 11 12 Q 8 11.5 7.2 14.5 Q 6.6 17 4 17.5 Q 8.5 20.5 11.5 17.5 Q 13 15.5 11 12 Z"
            {...s}
          />
          <Path d="M 14 20.5 L 20.5 20.5" {...s} />
        </>
      );
    case 'puppet': // string puppet: control bar, strings, little figure
      return (
        <>
          <Path d="M 5 3.5 L 19 3.5 M 8 3.5 L 8 13 M 16 3.5 L 16 13 M 12 3.5 L 12 7" {...s} />
          <Circle cx={12} cy={9} r={2} {...s} />
          <Path
            d="M 12 11 L 12 16.5 M 8 13 L 12 12.5 L 16 13 M 12 16.5 L 9.5 21 M 12 16.5 L 14.5 21"
            {...s}
          />
        </>
      );
    default: // theatre mask
      return (
        <>
          <Path d="M 4.5 5.5 Q 12 3 19.5 5.5 Q 19.5 16 12 20.5 Q 4.5 16 4.5 5.5 Z" {...s} />
          <Path
            d="M 8 10 Q 9.3 9 10.5 10 M 13.5 10 Q 14.7 9 16 10 M 9 14.5 Q 12 17 15 14.5"
            {...s}
          />
        </>
      );
  }
}
