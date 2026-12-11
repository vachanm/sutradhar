export type Script =
  | 'latin'
  | 'devanagari'
  | 'bengali'
  | 'gurmukhi'
  | 'gujarati'
  | 'odia'
  | 'tamil'
  | 'telugu'
  | 'kannada'
  | 'malayalam';

export type IndicScript = Exclude<Script, 'latin'>;

// Unicode blocks, in code-point order.
const RANGES: [number, number, IndicScript][] = [
  [0x0900, 0x097f, 'devanagari'],
  [0x0980, 0x09ff, 'bengali'],
  [0x0a00, 0x0a7f, 'gurmukhi'],
  [0x0a80, 0x0aff, 'gujarati'],
  [0x0b00, 0x0b7f, 'odia'],
  [0x0b80, 0x0bff, 'tamil'],
  [0x0c00, 0x0c7f, 'telugu'],
  [0x0c80, 0x0cff, 'kannada'],
  [0x0d00, 0x0d7f, 'malayalam'],
];

/**
 * The first Indic script found in the text, else 'latin'.
 * Code-mixed text ("Saturday ആറു മണിക്ക് show") gets the Indic font, which
 * also contains Latin glyphs, so the whole string renders in one font.
 */
export function detectScript(text: string): Script {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x0900 || c > 0x0d7f) continue;
    for (const [lo, hi, script] of RANGES) if (c >= lo && c <= hi) return script;
  }
  return 'latin';
}
