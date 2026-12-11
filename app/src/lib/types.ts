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

export type ArtForm = {
  slug: string;
  name: string;
  icon: string;
  region: string | null;
  description: string;
  has_story: boolean;
};

export type Story = {
  slug: string;
  name: string;
  language: string;
  available_languages: string[];
  sections: { id: string; title: string; text: string }[];
};

export type Guide = {
  id: string;
  name: string;
  languages: string[];
  areas: string[];
  bio: string | null;
  rate_hour: number;
  rate_day: number | null;
  verified: boolean;
  lat: number;
  lng: number;
  distance_km: number | null;
  slots?: { id: string; starts_at: string; ends_at: string; status: string }[];
};

export type Booking = {
  id: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'refunded' | 'expired';
  qty: number;
  price_each: number;
  tickets_amount: number;
  amount: number;
  deal_applied: boolean;
  referral_code: string | null;
  hold_expires_at: string | null;
  created_at: string;
  payment: { id: string; status: string; provider: 'mock' | 'razorpay'; test_mode: boolean };
  show: {
    id: string;
    title: string;
    starts_at: string;
    duration_min: number;
    art_form: string;
    media: string[];
    status: string;
    troupe_name: string;
    venue_name: string;
    venue_address: string | null;
    venue_lat: number;
    venue_lng: number;
  };
  guide: {
    id: string;
    name: string;
    phone: string | null;
    starts_at: string;
    hours: number;
    language: string;
    amount: number;
    status: string;
  } | null;
  ticket: {
    id: string;
    serial_no: string;
    qr_token: string;
    admits: number;
    checked_in_at: string | null;
  } | null;
};
