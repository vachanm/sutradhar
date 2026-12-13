/**
 * Sutradhar design tokens (CLAUDE.md §7). Folk, warm, crafted.
 * Colour names are stable — use these, never raw hex values in screens.
 */
export const colors = {
  ink: '#1F1612',
  // Lighter, cleaner surfaces (design revamp, 13 Dec 2026): cream page, white cards.
  paper: '#FAF6F0',
  sand: '#F2EADD',
  card: '#FFFFFF',
  vermilion: '#C0391A',
  vermilionDark: '#A02E14',
  turmeric: '#E9A23B',
  brass: '#B8862B',
  body: '#5A4A3F',
  muted: '#8A7666',
  onDark: '#D9CBB8',
  hairline: '#ECE3D6',
  success: '#2E7D4F',
  error: '#B3261E',
  white: '#FFFFFF',
  // derived tints (for backgrounds behind status text; text stays a full colour)
  successTint: '#E4F1E8',
  errorTint: '#F8E3E0',
  vermilionTint: '#FBE9E3',
  turmericTint: '#FCF0DC',
  brassDark: '#8A6420',
  inkSoft: '#3A2C24',
} as const;

export type ColorToken = keyof typeof colors;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { xs: 6, sm: 10, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** Touch targets (dp). Artist mode never goes below `artist`. */
export const touch = { min: 48, artist: 56, gap: 16 } as const;

export const motion = {
  fast: 200,
  base: 280,
  slow: 350,
  stagger: 60,
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
} as const;

/** Soft, low shadows (cheap on low-end Android: elevation only). */
export const shadow = {
  card: {
    shadowColor: '#3A2418',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#3A2418',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  bar: {
    shadowColor: '#3A2418',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -3 },
    elevation: 12,
  },
} as const;
