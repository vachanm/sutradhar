/** Shapes returned by the Sutradhar API (backend/app/api). */

export type Profile = {
  id: string;
  phone: string;
  name: string | null;
  role: 'customer' | 'artist' | 'guide' | 'helper';
  language: string;
  artist_id: string | null;
  guide_id: string | null;
  is_demo: boolean;
};

export type Show = {
  id: string;
  title: string;
  description: string | null;
  art_form: string;
  art_form_name: string;
  art_form_icon: string;
  starts_at: string;
  duration_min: number;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  seats_total: number;
  seats_taken: number;
  seats_left: number;
  price: number;
  deal_price: number | null;
  deal_active: boolean;
  effective_price: number;
  media: string[];
  story_languages: string[];
  family_friendly: boolean;
  accessibility_notes: string | null;
  split: { artist_percent: number; village_percent: number; platform_percent: number };
  artist: {
    id: string;
    troupe_name: string;
    verified: boolean;
    avatar: string | null;
    rating: number | null;
    reviews: number;
  };
  venue: {
    id: string;
    name: string;
    address: string | null;
    area: string | null;
    type: string;
    lat: number;
    lng: number;
  };
  distance_km: number | null;
};

export type DemoAccount = {
  phone: string;
  name: string;
  role: Profile['role'];
  language: string;
  troupe_name: string | null;
};
