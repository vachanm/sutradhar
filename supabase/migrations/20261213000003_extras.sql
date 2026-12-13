-- Phase 8: referral partners earn a declared fee on bookings made with their code.
create table public.referral_earnings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.referral_partners (id) on delete cascade,
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  amount int not null check (amount >= 0),
  status text not null default 'due' check (status in ('due', 'paid', 'cancelled')),
  created_at timestamptz not null default now()
);
create index referral_earnings_partner_idx on public.referral_earnings (partner_id, created_at desc);
alter table public.referral_earnings enable row level security;
