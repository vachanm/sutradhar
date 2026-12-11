-- Sutradhar core schema (CLAUDE.md §9).
-- Money is stored as whole rupees (int). Times are timestamptz (shows happen in IST).
-- Every table has RLS enabled with NO policies: the public anon key (shipped in
-- the APK) can read nothing. All access goes through the FastAPI backend, which
-- connects as the database owner.

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Point from latitude/longitude (WGS84).
create or replace function public.geo_point(lat double precision, lng double precision)
returns extensions.geography
language sql immutable set search_path = public, extensions as $$
  select extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
$$;

-- A wall-clock time in India, `day_offset` days from today (IST), as timestamptz.
create or replace function public.ist_at(day_offset int, t time)
returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Kolkata')::date + day_offset) + t) at time zone 'Asia/Kolkata'
$$;

-- Next given weekday (0 = Sunday … 6 = Saturday) at a wall-clock time in IST.
-- Today counts if it is that weekday.
create or replace function public.ist_next_dow(dow int, t time)
returns timestamptz language sql stable as $$
  select public.ist_at(
    ((dow - extract(dow from (now() at time zone 'Asia/Kolkata'))::int) + 7) % 7, t)
$$;

-- ---------------------------------------------------------------------------
-- people
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  name text,
  role text not null default 'customer' check (role in ('customer', 'artist', 'guide', 'helper')),
  language text not null default 'en',
  home_location extensions.geography(point, 4326),
  avatar_url text,
  push_token text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index otp_challenges_phone_idx on public.otp_challenges (phone, created_at desc);

create table public.art_forms (
  slug text primary key,
  name jsonb not null,                       -- {"en": "...", "ml": "...", ...}
  icon text not null default 'theatre',      -- ArtFormIcon slug in the app
  region text,
  description jsonb not null default '{}',
  story_sections jsonb not null default '{}', -- {"en": [{id,title,text}], "hi": [...]}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.artists (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  troupe_name text not null,
  art_forms text[] not null default '{}',
  bio text,
  bio_translations jsonb not null default '{}',
  troupe_size int check (troupe_size > 0),
  home_location extensions.geography(point, 4326),
  travel_radius_km int check (travel_radius_km >= 0),
  usual_fee int check (usual_fee >= 0),
  languages text[] not null default '{}',
  video_url text,
  avatar_media text,
  verified boolean not null default false,
  verification_notes text,
  consent_audio_url text,
  consent_at timestamptz,
  managed_by_helper_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.troupe_members (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  name text not null,
  phone text,
  role text,
  share_percent numeric(5, 2) not null default 0 check (share_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guides (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  languages text[] not null default '{}',
  areas text[] not null default '{}',
  bio text,
  home_location extensions.geography(point, 4326),
  rate_hour int not null check (rate_hour >= 0),
  rate_day int check (rate_day >= 0),
  meeting_points jsonb not null default '[]',
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.referral_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('driver', 'hotel', 'homestay')),
  code text not null unique,
  fee_percent numeric(5, 2) not null check (fee_percent between 0 and 50),
  phone text,
  area text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- shows, venues, bookings, tickets
-- ---------------------------------------------------------------------------

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  area text,
  location extensions.geography(point, 4326) not null,
  capacity int check (capacity > 0),
  type text not null default 'hall'
    check (type in ('theatre', 'hall', 'homestay', 'temple_ground', 'school', 'outdoor', 'workshop', 'other')),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index venues_location_idx on public.venues using gist (location);

create table public.shows (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  venue_id uuid not null references public.venues (id),
  art_form text not null references public.art_forms (slug),
  title text not null,
  description text,
  description_translations jsonb not null default '{}',
  starts_at timestamptz not null,
  duration_min int not null check (duration_min > 0),
  seats_total int not null check (seats_total > 0),
  price int not null check (price >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'completed')),
  media text[] not null default '{}',          -- 'asset:<name>' for bundled photos, else URLs
  story_sections jsonb not null default '{}',
  story_languages text[] not null default '{}',
  family_friendly boolean not null default true,
  accessibility_notes text,
  deal_price int check (deal_price >= 0),
  deal_active boolean not null default false,
  artist_share_percent numeric(5, 2) not null default 80,
  village_fund_percent numeric(5, 2) not null default 10,
  published_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deal_below_price check (deal_price is null or deal_price < price),
  constraint split_le_100 check (artist_share_percent + village_fund_percent <= 100)
);
create index shows_starts_idx on public.shows (status, starts_at);
create index shows_artist_idx on public.shows (artist_id, starts_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('ticket', 'advance', 'balance', 'tip', 'payout', 'guide')),
  amount int not null check (amount >= 0),
  status text not null default 'created' check (status in ('created', 'pending', 'paid', 'failed', 'refunded')),
  provider text not null default 'mock' check (provider in ('mock', 'razorpay')),
  provider_ref text,
  test_mode boolean not null default true,
  payer_id uuid references public.profiles (id) on delete set null,
  payee_artist_id uuid references public.artists (id) on delete set null,
  booking_id uuid,
  contract_id uuid,
  guide_booking_id uuid,
  due_date date,
  paid_at timestamptz,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guide_slots (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.guides (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'booked', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint slot_order check (ends_at > starts_at)
);
create index guide_slots_idx on public.guide_slots (guide_id, starts_at);

create table public.guide_bookings (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.guides (id),
  slot_id uuid references public.guide_slots (id) on delete set null,
  customer_id uuid not null references public.profiles (id),
  show_id uuid references public.shows (id) on delete set null,
  starts_at timestamptz not null,
  hours numeric(4, 1) not null check (hours > 0),
  language text,
  amount int not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'completed')),
  payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id),
  customer_id uuid not null references public.profiles (id),
  qty int not null check (qty between 1 and 20),
  price_each int not null check (price_each >= 0),
  amount int not null check (amount >= 0),
  deal_applied boolean not null default false,
  guide_booking_id uuid references public.guide_bookings (id) on delete set null,
  referral_code text references public.referral_partners (code) on update cascade,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'cancelled', 'refunded', 'expired')),
  hold_expires_at timestamptz,
  payment_id uuid references public.payments (id) on delete set null,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_show_idx on public.bookings (show_id, status);
create index bookings_customer_idx on public.bookings (customer_id, created_at desc);

create sequence public.ticket_serial_seq start 1001;

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  serial_no text not null unique default ('SDR-' || lpad(nextval('public.ticket_serial_seq')::text, 6, '0')),
  qr_token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  admits int not null check (admits > 0),
  checked_in_at timestamptz,
  checked_in_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payments
  add constraint payments_booking_fk foreign key (booking_id) references public.bookings (id) on delete set null,
  add constraint payments_guide_booking_fk foreign key (guide_booking_id) references public.guide_bookings (id) on delete set null;

-- ---------------------------------------------------------------------------
-- private bookings: requests → quotes → contracts
-- ---------------------------------------------------------------------------

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.profiles (id),
  organisation text,
  event_type text not null,
  art_form text references public.art_forms (slug),
  event_date date not null,
  start_time time,
  audience_size int check (audience_size > 0),
  budget int check (budget >= 0),
  location_text text,
  location extensions.geography(point, 4326),
  details jsonb not null default '{}',
  status text not null default 'open'
    check (status in ('open', 'quoted', 'accepted', 'contracted', 'cancelled', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Which artists a request was sent to (their inbox).
create table public.request_recipients (
  request_id uuid not null references public.requests (id) on delete cascade,
  artist_id uuid not null references public.artists (id) on delete cascade,
  status text not null default 'new' check (status in ('new', 'seen', 'quoted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (request_id, artist_id)
);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  artist_id uuid not null references public.artists (id),
  amount int not null check (amount >= 0),
  advance_percent int not null default 30 check (advance_percent between 0 and 100),
  terms jsonb not null default '{}',
  message text,
  parent_quote_id uuid references public.quotes (id),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'countered', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null unique references public.quotes (id),
  request_id uuid not null references public.requests (id),
  artist_id uuid not null references public.artists (id),
  organiser_id uuid not null references public.profiles (id),
  terms jsonb not null,
  event_date date not null,
  fee int not null check (fee >= 0),
  advance_percent int not null check (advance_percent between 0 and 100),
  balance_due_date date,
  pdf_url text,
  artist_confirmed_at timestamptz,
  organiser_confirmed_at timestamptz,
  otp_verified boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'artist_signed', 'signed', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payments
  add constraint payments_contract_fk foreign key (contract_id) references public.contracts (id) on delete set null;

create table public.payment_reminders (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  contract_id uuid references public.contracts (id) on delete cascade,
  day_after_event int not null,
  channel text not null default 'in_app' check (channel in ('in_app', 'push', 'escalation')),
  message text not null,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id),
  amount int not null check (amount >= 0),
  split jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'processing', 'paid', 'failed')),
  test_mode boolean not null default true,
  period_start date,
  period_end date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- after the show
-- ---------------------------------------------------------------------------

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  show_id uuid references public.shows (id) on delete set null,
  artist_id uuid not null references public.artists (id) on delete cascade,
  customer_id uuid not null references public.profiles (id),
  rating int not null check (rating between 1 and 5),
  text text,
  language text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (show_id, customer_id)
);

create table public.tips (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id),
  show_id uuid references public.shows (id) on delete set null,
  customer_id uuid not null references public.profiles (id),
  amount int not null check (amount > 0),
  message text,
  payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.follows (
  customer_id uuid not null references public.profiles (id) on delete cascade,
  artist_id uuid not null references public.artists (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, artist_id)
);

create table public.saved_shows (
  customer_id uuid not null references public.profiles (id) on delete cascade,
  show_id uuid not null references public.shows (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, show_id)
);

-- ---------------------------------------------------------------------------
-- the agent
-- ---------------------------------------------------------------------------

create table public.agent_sessions (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  state jsonb not null default '{}',
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.agent_sessions (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool', 'system')),
  text text,
  original_language_text text,
  language text,
  audio_url text,
  tool_calls jsonb,
  created_at timestamptz not null default now()
);
create index agent_messages_session_idx on public.agent_messages (session_id, created_at);

create table public.agent_memory (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  unique (artist_id, key)
);

create table public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  session_id uuid references public.agent_sessions (id) on delete set null,
  tool text not null,
  args jsonb not null,
  summary text not null,
  summary_translations jsonb not null default '{}',
  requires_otp boolean not null default false,
  status text not null default 'waiting'
    check (status in ('waiting', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  expires_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id),
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pending_actions_artist_idx on public.pending_actions (artist_id, status, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text,
  audio_url text,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  on_behalf_of uuid references public.profiles (id) on delete set null,
  action text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- views
-- ---------------------------------------------------------------------------

-- Seats taken = confirmed + unexpired holds.
create view public.show_stats with (security_invoker = true) as
select
  s.id as show_id,
  coalesce(sum(b.qty) filter (
    where b.status = 'confirmed' or (b.status = 'pending' and b.hold_expires_at > now())), 0)::int as seats_taken,
  coalesce(sum(b.qty) filter (where b.status = 'confirmed'), 0)::int as seats_sold,
  coalesce(sum(b.amount) filter (where b.status = 'confirmed'), 0)::int as revenue,
  count(t.checked_in_at)::int as checked_in
from public.shows s
left join public.bookings b on b.show_id = s.id
left join public.tickets t on t.booking_id = b.id
group by s.id;

create view public.artist_ratings with (security_invoker = true) as
select artist_id, round(avg(rating)::numeric, 1) as rating, count(*)::int as reviews
from public.reviews
group by artist_id;

-- ---------------------------------------------------------------------------
-- updated_at triggers + RLS (deny-all for anon/authenticated)
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'art_forms', 'artists', 'troupe_members', 'guides', 'referral_partners', 'venues',
    'shows', 'payments', 'guide_slots', 'guide_bookings', 'bookings', 'tickets', 'requests',
    'request_recipients', 'quotes', 'contracts', 'payouts', 'reviews', 'tips', 'agent_sessions',
    'pending_actions'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;

  foreach t in array array[
    'profiles', 'otp_challenges', 'art_forms', 'artists', 'troupe_members', 'guides',
    'referral_partners', 'venues', 'shows', 'payments', 'guide_slots', 'guide_bookings', 'bookings',
    'tickets', 'requests', 'request_recipients', 'quotes', 'contracts', 'payment_reminders',
    'payouts', 'reviews', 'tips', 'follows', 'saved_shows', 'agent_sessions', 'agent_messages',
    'agent_memory', 'pending_actions', 'notifications', 'audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on public.show_stats, public.artist_ratings from anon, authenticated;
revoke all on sequence public.ticket_serial_seq from anon, authenticated;
