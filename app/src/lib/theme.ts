/**
 * Sutradhar design tokens (CLAUDE.md §7.1). Phase 1 expands this with
 * typography, spacing and components; keep the colour names stable.
 */
export const colors = {
  ink: '#1F1612',
  paper: '#F7F0E6',
  sand: '#EFE4D3',
  card: '#FFFAF2',
  vermilion: '#C0391A',
  turmeric: '#E9A23B',
  brass: '#B8862B',
  body: '#5A4A3F',
  muted: '#8A7666',
  onDark: '#D9CBB8',
  hairline: '#D8C7B0',
  success: '#2E7D4F',
  error: '#B3261E',
} as const;

export type ColorToken = keyof typeof colors;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
