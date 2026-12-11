import type { ShowFilters } from '@/lib/queries';

export type ExploreFilters = {
  when: 'any' | 'tonight' | 'tomorrow' | 'weekend' | 'date';
  on?: string; // YYYY-MM-DD when `when === 'date'`
  artForm?: string;
  radiusKm?: number;
  maxPrice?: number;
  storyLanguage?: string;
  family: boolean;
};

export const DEFAULT_FILTERS: ExploreFilters = { when: 'any', family: false };

export function activeFilterCount(f: ExploreFilters): number {
  return [
    f.when !== 'any',
    !!f.artForm,
    f.radiusKm != null,
    f.maxPrice != null,
    !!f.storyLanguage,
    f.family,
  ].filter(Boolean).length;
}

export function toQuery(f: ExploreFilters): ShowFilters {
  return {
    when: f.when === 'any' || f.when === 'date' ? 'upcoming' : f.when,
    on: f.when === 'date' ? f.on : undefined,
    art_form: f.artForm,
    radius_km: f.radiusKm,
    max_price: f.maxPrice,
    story_language: f.storyLanguage,
    family: f.family || undefined,
  };
}

/** Next 7 days in IST as YYYY-MM-DD plus weekday/day/month indexes. */
export function nextDays(n = 7) {
  const out: { iso: string; dow: number; day: number; month: number }[] = [];
  const nowIst = new Date(Date.now() + 330 * 60_000);
  for (let i = 0; i < n; i++) {
    const d = new Date(
      Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + i),
    );
    out.push({
      iso: d.toISOString().slice(0, 10),
      dow: d.getUTCDay(),
      day: d.getUTCDate(),
      month: d.getUTCMonth(),
    });
  }
  return out;
}
