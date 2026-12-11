/**
 * Sutradhar design tokens (CLAUDE.md §7). Folk, warm, crafted.
 * Colour names are stable — use these, never raw hex values in screens.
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
  // derived tints (for backgrounds behind status text; text stays a full colour)
  successTint: '#E2EFE6',
  errorTint: '#F6E0DD',
  vermilionTint: '#F6E1D9',
  turmericTint: '#FBEBD2',
  brassDark: '#8A6420',
  inkSoft: '#3A2C24',
} as const;

export type ColorToken = keyof typeof colors;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { xs: 4, sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Touch targets (dp). Artist mode never goes below `artist`. */
export const touch = { min: 48, artist: 56, gap: 16 } as const;

export const motion = {
  fast: 200,
  base: 280,
  slow: 350,
  stagger: 60,
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
} as const;

/** Light, warm shadow. Cheap on low-end Android (elevation only). */
export const shadow = {
  card: {
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;
