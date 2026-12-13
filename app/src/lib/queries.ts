import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { currentLanguage } from '@/i18n';

import { apiGet } from './api';
import { sendOrQueue } from './outbox';
import { useAuth } from './auth';
import type {
  ArtForm,
  ArtistProfile,
  Booking,
  Dashboard,
  Earnings,
  Guide,
  ManagedShow,
  OwnerShow,
  PriceSuggestion,
  Show,
  Story,
  Venue,
} from './types';

export type ShowFilters = {
  when?: 'tonight' | 'tomorrow' | 'weekend' | 'upcoming';
  on?: string; // YYYY-MM-DD
  art_form?: string;
  radius_km?: number;
  max_price?: number;
  story_language?: string;
  family?: boolean;
  deals?: boolean;
  q?: string;
  sort?: 'time' | 'distance';
  limit?: number;
};

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function useShows(filters: ShowFilters, at?: { lat: number; lng: number }) {
  const lang = currentLanguage();
  const params = { ...filters, lat: at?.lat, lng: at?.lng, lang };
  return useQuery({
    queryKey: ['shows', params],
    queryFn: () => apiGet<Show[]>(`/shows${qs(params)}`),
  });
}

export function useShow(id: string, at?: { lat: number; lng: number }) {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['show', id, lang, at?.lat, at?.lng],
    queryFn: () => apiGet<Show>(`/shows/${id}${qs({ lang, lat: at?.lat, lng: at?.lng })}`),
    refetchInterval: 15_000, // live seats left
  });
}

export function useArtForms() {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['art-forms', lang],
    queryFn: () => apiGet<ArtForm[]>(`/art-forms?lang=${lang}`),
    staleTime: 60 * 60_000,
  });
}

export function useStory(slug: string | undefined) {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['story', slug, lang],
    queryFn: () => apiGet<Story>(`/art-forms/${slug}/story?lang=${lang}`),
    enabled: !!slug,
    staleTime: 60 * 60_000,
  });
}

export function useGuides(params: {
  lat: number;
  lng: number;
  radius_km?: number;
  language?: string;
}) {
  return useQuery({
    queryKey: ['guides', params],
    queryFn: () => apiGet<Guide[]>(`/guides${qs(params)}`),
  });
}

export function useGuide(id: string | undefined) {
  return useQuery({
    queryKey: ['guide', id],
    queryFn: () => apiGet<Guide>(`/guides/${id}`),
    enabled: !!id,
  });
}

export function useTickets() {
  const token = useAuth((s) => s.token);
  return useQuery({
    queryKey: ['tickets'],
    queryFn: () => apiGet<Booking[]>('/tickets'),
    enabled: !!token,
  });
}

export function useBookings() {
  const token = useAuth((s) => s.token);
  return useQuery({
    queryKey: ['bookings'],
    queryFn: () => apiGet<Booking[]>('/bookings'),
    enabled: !!token,
  });
}

export function useBooking(id: string | undefined) {
  return useQuery({
    queryKey: ['booking', id],
    queryFn: () => apiGet<Booking>(`/bookings/${id}`),
    enabled: !!id,
  });
}

export function useSaved() {
  const qc = useQueryClient();
  const token = useAuth((s) => s.token);
  const ids = useQuery({
    queryKey: ['saved-ids'],
    queryFn: () => apiGet<string[]>('/me/saved/ids'),
    enabled: !!token,
  });
  const toggle = useMutation({
    mutationFn: ({ id, save }: { id: string; save: boolean }) =>
      sendOrQueue(`/me/saved/${id}`, save ? 'PUT' : 'DELETE'),
    onMutate: async ({ id, save }) => {
      qc.setQueryData<string[]>(['saved-ids'], (old = []) =>
        save ? [...old, id] : old.filter((x) => x !== id),
      );
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['saved-ids'] });
      qc.invalidateQueries({ queryKey: ['saved'] });
    },
  });
  return { ids: new Set(ids.data ?? []), toggle };
}

export function useSavedShows() {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['saved', lang],
    queryFn: () => apiGet<Show[]>(`/me/saved?lang=${lang}`),
  });
}

// --- artist ---------------------------------------------------------------------

export function useMyArtist() {
  const lang = currentLanguage();
  const token = useAuth((s) => s.token);
  return useQuery({
    queryKey: ['me-artist', lang],
    queryFn: () => apiGet<ArtistProfile>(`/me/artist?lang=${lang}`),
    enabled: !!token,
  });
}

export function useDashboard() {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['dashboard', lang],
    queryFn: () => apiGet<Dashboard>(`/me/dashboard?lang=${lang}`),
    refetchInterval: 30_000,
  });
}

export function useMyShows() {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['my-shows', lang],
    queryFn: () => apiGet<OwnerShow[]>(`/me/shows?lang=${lang}`),
  });
}

export function useManagedShow(id: string | undefined) {
  const lang = currentLanguage();
  return useQuery({
    queryKey: ['managed-show', id, lang],
    queryFn: () => apiGet<ManagedShow>(`/me/shows/${id}?lang=${lang}`),
    enabled: !!id,
    refetchInterval: 15_000,
  });
}

export function useEarnings(period: Earnings['period']) {
  return useQuery({
    queryKey: ['earnings', period],
    queryFn: () => apiGet<Earnings>(`/me/earnings?period=${period}`),
  });
}

export function useVenues(at: { lat: number; lng: number } | null, q?: string) {
  return useQuery({
    queryKey: ['venues', at?.lat, at?.lng, q],
    queryFn: () => apiGet<Venue[]>(`/venues${qs({ lat: at?.lat, lng: at?.lng, q, limit: 30 })}`),
  });
}

export function usePriceSuggestion(p: { art_form?: string; venue_id?: string; seats?: number }) {
  return useQuery({
    queryKey: ['price', p],
    queryFn: () => apiGet<PriceSuggestion>(`/pricing/suggest${qs(p)}`),
    enabled: !!(p.art_form && p.venue_id && p.seats),
  });
}
