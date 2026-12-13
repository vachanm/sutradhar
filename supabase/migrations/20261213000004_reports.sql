-- Reports of scam / fake shows. Three different reporters hide a show until someone reviews it.
create table public.show_reports (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('scam', 'did_not_happen', 'wrong_info', 'unsafe', 'other')),
  details text,
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (show_id, reporter_id)
);
create index show_reports_show_idx on public.show_reports (show_id, status);
alter table public.show_reports enable row level security;

alter table public.shows add column hidden_for_review boolean not null default false;
