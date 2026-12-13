-- Artist availability (set by voice: "free all weekend except Sunday morning").
create table public.availability (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.artists (id) on delete cascade,
  date date not null,
  part text not null default 'all' check (part in ('morning', 'afternoon', 'evening', 'all')),
  status text not null check (status in ('free', 'busy')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (artist_id, date, part)
);
create trigger availability_updated_at before update on public.availability
  for each row execute function public.set_updated_at();
alter table public.availability enable row level security;

-- Session language + provider-native, append-only history live in agent_sessions.state.
alter table public.agent_sessions add column if not exists language text;
create index if not exists agent_sessions_artist_idx on public.agent_sessions (artist_id, last_active_at desc);
