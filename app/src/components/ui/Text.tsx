import { Children, isValidElement, type ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { fontFamilyFor, useLoadedScripts, type FontRole, type FontWeight } from '@/lib/fonts';
import { detectScript } from '@/lib/script';
import { colors, type ColorToken } from '@/lib/theme';
import { useUIMode } from '@/lib/ui-mode';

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

const SCALE: Record<TextVariant, { size: number; role: FontRole; weight: FontWeight }> = {
  display: { size: 34, role: 'display', weight: 'bold' },
  h1: { size: 26, role: 'display', weight: 'bold' },
  h2: { size: 20, role: 'display', weight: 'medium' },
  title: { size: 18, role: 'ui', weight: 'bold' },
  body: { size: 17, role: 'ui', weight: 'regular' },
  bodyStrong: { size: 17, role: 'ui', weight: 'bold' },
  label: { size: 15, role: 'ui', weight: 'medium' },
  caption: { size: 15, role: 'ui', weight: 'regular' },
  eyebrow: { size: 13, role: 'ui', weight: 'bold' },
  number: { size: 34, role: 'display', weight: 'bold' },
};

/** Sizes for a variant in the current mode (artist mode is one step larger). */
export function useTypeSize(variant: TextVariant): number {
  const mode = useUIMode();
  const base = SCALE[variant].size;
  if (mode !== 'artist') return base;
  return base + (variant === 'eyebrow' ? 1 : 2);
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
  const lineHeight = Math.round(size * (latin ? (spec.role === 'display' ? 1.2 : 1.38) : 1.6));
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
          letterSpacing: isEyebrow && latin ? 1.4 : undefined,
          textTransform: isEyebrow && latin ? 'uppercase' : undefined,
        },
        style,
      ]}>
      {children}
    </RNText>
  );
}
