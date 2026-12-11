import { useId } from 'react';

/** SVG-safe unique id (React's useId contains ':' which breaks url(#id)). */
export function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}
