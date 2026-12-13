import { Children, isValidElement, type ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { fontFamilyFor, useLoadedScripts, type FontRole, type FontWeight } from '@/lib/fonts';
import { detectScript } from '@/lib/script';
import { colors, type ColorToken } from '@/lib/theme';

export type TextVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'title'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'eyebrow'
  | 'number';

const SCALE: Record<
  TextVariant,
  { size: number; role: FontRole; weight: FontWeight; tracking?: number }
> = {
  display: { size: 30, role: 'display', weight: 'bold', tracking: -0.8 },
  h1: { size: 24, role: 'display', weight: 'bold', tracking: -0.5 },
  h2: { size: 19, role: 'display', weight: 'medium', tracking: -0.3 },
  title: { size: 17, role: 'ui', weight: 'bold', tracking: -0.1 },
  body: { size: 16, role: 'ui', weight: 'regular' },
  bodyStrong: { size: 16, role: 'ui', weight: 'bold' },
  label: { size: 14, role: 'ui', weight: 'medium' },
  caption: { size: 14, role: 'ui', weight: 'regular' },
  eyebrow: { size: 12, role: 'ui', weight: 'bold' },
  number: { size: 28, role: 'display', weight: 'bold', tracking: -0.6 },
};

/** Size for a variant. Artist and customer sides share one type scale (team decision, 11 Dec). */
export function useTypeSize(variant: TextVariant): number {
  return SCALE[variant].size;
}

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
  weight?: FontWeight;
  children?: ReactNode;
};

function plainText(children: ReactNode): string {
  let out = '';
  Children.forEach(children, (c) => {
    if (typeof c === 'string' || typeof c === 'number') out += c;
    else if (isValidElement<{ children?: ReactNode }>(c)) out += plainText(c.props.children);
  });
  return out;
}

/**
 * The only Text to use in screens. Picks the font from the script actually
 * in the text (so Malayalam names in an English UI still render properly),
 * sets Indic-friendly line heights, and respects system font scaling.
 */
export function Text({
  variant = 'body',
  color = 'ink',
  align,
  weight,
  style,
  children,
  ...rest
}: TextProps) {
  const loaded = useLoadedScripts();
  const spec = SCALE[variant];
  const size = useTypeSize(variant);
  const script = detectScript(plainText(children));
  const latin = script === 'latin';
  const family = fontFamilyFor(script, spec.role, weight ?? spec.weight, loaded);
  const lineHeight = Math.round(size * (latin ? (spec.role === 'display' ? 1.22 : 1.4) : 1.6));
  const isEyebrow = variant === 'eyebrow';

  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[
        {
          fontFamily: family,
          // system-font fallback for a not-yet-loaded Indic font still needs weight
          fontWeight: family ? undefined : (weight ?? spec.weight) === 'regular' ? '400' : '700',
          fontSize: size,
          lineHeight,
          color: colors[color],
          textAlign: align,
          letterSpacing: latin ? (isEyebrow ? 0.9 : spec.tracking) : undefined,
          textTransform: isEyebrow && latin ? 'uppercase' : undefined,
        },
        style,
      ]}>
      {children}
    </RNText>
  );
}
