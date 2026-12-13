-- Phase 6: devices (push tokens + last known place) and richer notifications.
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  install_id text not null unique,            -- random id the app keeps on the phone
  profile_id uuid not null references public.profiles (id) on delete cascade,
  expo_token text,                            -- null in Expo Go on Android (no remote push there)
  platform text,
  language text,
  location extensions.geography(point, 4326), -- where the user is browsing (GPS or demo place)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index devices_profile_idx on public.devices (profile_id);
create index devices_location_idx on public.devices using gist (location);
alter table public.devices enable row level security;

alter table public.notifications
  add column kind text not null default 'info',   -- agent | deal | booking | reminder | payment | summary | cancel | info
  add column language text,
  add column dedupe_key text,
  add column pushed_at timestamptz;
create unique index notifications_dedupe_idx on public.notifications (dedupe_key) where dedupe_key is not null;
