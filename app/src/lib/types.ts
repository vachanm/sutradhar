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

export type ArtFormCategory =
  | 'dance'
  | 'theatre'
  | 'ritual'
  | 'martial'
  | 'drums'
  | 'music'
  | 'puppetry'
  | 'story'
  | 'painting'
  | 'craft'
  | 'walk';

export type ArtForm = {
  slug: string;
  name: string;
  icon: string;
  region: string | null;
  category: ArtFormCategory | null;
  is_custom: boolean;
  description: string;
  has_story: boolean;
  upcoming_shows: number;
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
  meeting_points?: { name: string; lat?: number; lng?: number }[];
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
    artist_id: string;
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

export type ArtistProfile = {
  id: string;
  name: string;
  phone: string;
  troupe_name: string;
  art_forms: { slug: string; name: string; icon: string }[];
  bio: string | null;
  troupe_size: number;
  travel_radius_km: number | null;
  usual_fee: number | null;
  languages: string[];
  verified: boolean;
  avatar: string | null;
  rating: number | null;
  reviews: number;
  lat: number | null;
  lng: number | null;
  members: {
    id: string;
    name: string;
    phone: string | null;
    role: string | null;
    share_percent: number;
  }[];
};

export type OwnerShow = Show & { seats_sold: number; revenue: number; checked_in: number };

export type Dashboard = {
  artist: { id: string; name: string; troupe_name: string };
  next_show: OwnerShow | null;
  week: { earned: number; tickets: number; upcoming: number };
  balance: number;
  drafts: number;
  new_requests: number;
  pending_approvals: number;
};

export type ManagedShow = OwnerShow & {
  venue_id: string;
  description_raw: string | null;
  bookings: {
    id: string;
    qty: number;
    amount: number;
    status: string;
    created_at: string;
    name: string | null;
    serial_no: string | null;
    checked_in_at: string | null;
  }[];
};

export type Earnings = {
  period: 'week' | 'month' | 'all';
  shows: {
    show_id: string;
    title: string;
    starts_at: string;
    status: string;
    tickets: number;
    gross: number;
    artist_share: number;
    village_fund: number;
    platform: number;
  }[];
  private: {
    id: string;
    type: string;
    amount: number;
    paid_at: string;
    organisation: string | null;
  }[];
  totals: {
    gross: number;
    artist_share: number;
    village_fund: number;
    private: number;
    earned: number;
  };
  balance: number;
  payouts: {
    id: string;
    amount: number;
    split: { name: string; share_percent: number; amount: number }[];
    status: string;
    test_mode: boolean;
    created_at: string;
  }[];
};

export type Venue = {
  id: string;
  name: string;
  address: string | null;
  area: string | null;
  capacity: number | null;
  type: string;
  lat: number;
  lng: number;
  distance_km: number | null;
};

export type PriceSuggestion = {
  lines: { key: string; amount: number; detail: string }[];
  total_cost: number;
  break_even_price: number;
  suggested_price: number;
  similar_min: number | null;
  similar_median: number | null;
  similar_max: number | null;
  similar_count: number;
  expected_fill_percent: number;
  artist_share_percent: number;
  travel_km: number;
};

export type PendingAction = {
  id: string;
  tool: string;
  status: 'waiting' | 'approved' | 'rejected' | 'expired' | 'executed' | 'failed';
  summary: string;
  summary_en: string;
  rows: { key: string; value: string }[];
  amount: number | null;
  requires_otp: boolean;
  created_at: string;
  decided_at: string | null;
  result: Record<string, unknown> | null;
  show_id?: string | null;
};

export type AgentCard =
  | { type: 'show'; show: OwnerShow }
  | { type: 'approval'; action: PendingAction }
  | { type: 'earnings'; period: string; totals: Earnings['totals']; balance: number }
  | { type: 'price'; suggestion: PriceSuggestion; venue: string }
  | { type: 'request'; request: InboxItem };

export type AgentTurn = {
  session_id: string;
  transcript: { original: string; english: string; language: string | null } | null;
  reply: { text: string; language: string; audio_url: string | null };
  cards: AgentCard[];
  pending: PendingAction[];
};

// --- private bookings (Phase 7) ---------------------------------------------------------

export type ContractPayment = {
  id: string;
  type: 'advance' | 'balance';
  amount: number;
  status: 'created' | 'pending' | 'paid' | 'failed' | 'refunded';
  due_date: string | null;
  paid_at: string | null;
  provider: string;
};

export type PaymentReminder = {
  day_after_event: number;
  channel: 'in_app' | 'push' | 'escalation';
  message: string;
  sent_at: string;
};

export type ContractTerms = {
  organiser: string;
  contact_name: string | null;
  troupe: string;
  art_form: string;
  event_type: string;
  event_date: string;
  start_time: string | null;
  duration_min: number;
  audience_size: number | null;
  venue: string;
  performers: number | null;
  fee: number;
  advance_percent: number;
  advance: number;
  balance: number;
  cancellation: string;
  notes: string | null;
};

export type Contract = {
  id: string;
  status: 'draft' | 'artist_signed' | 'signed' | 'completed' | 'cancelled';
  terms: ContractTerms;
  fee: number;
  advance_percent: number;
  event_date: string;
  artist_confirmed_at: string | null;
  organiser_confirmed_at: string | null;
  otp_verified: boolean;
  summary: string;
  summary_local: string;
  payments: ContractPayment[];
  reminders: PaymentReminder[];
  pending_action_id: string | null;
};

export type Quote = {
  id: string;
  artist_id: string;
  amount: number;
  advance_percent: number;
  message: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'withdrawn';
  created_at: string;
  troupe_name: string;
  verified: boolean;
  rating: number | null;
  reviews: number | null;
};

export type PrivateRequest = {
  id: string;
  organisation: string | null;
  event_type: string;
  art_form: string | null;
  art_form_name: string | null;
  art_form_icon: string | null;
  event_date: string;
  start_time: string | null;
  audience_size: number | null;
  budget: number | null;
  location_text: string | null;
  details: {
    duration_min?: number;
    notes?: string;
    contact_name?: string;
    substitutes?: { artist_id: string; troupe_name: string; km: number | null }[];
  };
  status: 'open' | 'quoted' | 'accepted' | 'contracted' | 'cancelled' | 'closed';
  organiser_name: string | null;
  sent_to: number;
  quotes: Quote[];
  contract: Contract | null;
  my_status?: 'new' | 'seen' | 'quoted' | 'declined' | null;
  created_at: string;
};

export type RequestSummary = {
  id: string;
  organisation: string | null;
  event_type: string;
  event_date: string;
  budget: number | null;
  status: PrivateRequest['status'];
  art_form_name: string | null;
  art_form_icon: string | null;
  quotes_waiting: number;
  contract_status: Contract['status'] | null;
};

export type InboxItem = {
  id: string;
  organisation: string | null;
  event_type: string;
  event_date: string;
  start_time: string | null;
  audience_size: number | null;
  budget: number | null;
  location_text: string | null;
  status: PrivateRequest['status'];
  my_status: 'new' | 'seen' | 'quoted' | 'declined';
  art_form_name: string | null;
  art_form_icon: string | null;
  contract_id: string | null;
  contract_status: Contract['status'] | null;
  fee: number | null;
  amount_due: number;
};

// --- Phase 8 ---------------------------------------------------------------------------------

export type ShowStory = {
  show: { id: string; title: string; troupe: string };
  art_form: { slug: string; name: string };
  language: string;
  auto_translated: boolean;
  languages: string[];
  sections: { id: string; title: string; text: string }[];
};

export type Review = {
  rating: number;
  text: string | null;
  language: string | null;
  created_at: string;
  show_title: string | null;
  name: string;
};

export type GuideBooking = {
  id: string;
  guide_id: string;
  starts_at: string;
  hours: number;
  language: string | null;
  amount: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  payment_id: string;
  guide_name: string;
  languages: string[];
  meeting_points: { name: string; lat?: number; lng?: number }[];
  guide_phone: string | null;
};

export type GuideHome = {
  guide: {
    id: string;
    name: string | null;
    languages: string[];
    areas: string[];
    bio: string | null;
    rate_hour: number;
    rate_day: number | null;
    meeting_points: { name: string; lat?: number; lng?: number }[];
    verified: boolean;
  };
  slots: {
    id: string;
    starts_at: string;
    ends_at: string;
    status: 'open' | 'booked' | 'blocked';
  }[];
  bookings: {
    id: string;
    starts_at: string;
    hours: number;
    language: string | null;
    amount: number;
    status: string;
    customer: string;
    customer_phone: string | null;
    show_title: string | null;
  }[];
  week_earned: number;
};

export type ReferralPartner = {
  name: string;
  type: 'driver' | 'hotel' | 'homestay';
  code: string;
  area: string | null;
  fee_percent: number;
  earned?: number;
  bookings?: number;
};
