-- Home banner background modes and saved auto-detected stops.
-- Safe to re-run. Does not modify RLS policies.

alter table public.home_banners
  add column if not exists background_mode text not null default 'auto';

alter table public.home_banners
  add column if not exists background_color_2 text not null default '#ffffff';

alter table public.home_banners
  add column if not exists background_direction text not null default 'to bottom';

alter table public.home_banners
  add column if not exists background_stops jsonb;
