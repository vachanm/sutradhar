-- Art forms are a catalogue (≈140 Indian forms) plus forms artists add themselves.
alter table public.art_forms
  add column category text,                    -- dance | theatre | ritual | martial | drums | music | puppetry | story | painting | craft | walk
  add column is_custom boolean not null default false,
  add column added_by uuid references public.profiles (id) on delete set null;

create index art_forms_name_en_idx on public.art_forms (lower(name->>'en'));
