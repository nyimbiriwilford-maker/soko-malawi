-- Home banner card appearance: background colour and text theme.
-- Safe to re-run. Does not modify RLS policies.

alter table public.home_banners
  add column if not exists background_color text not null default '#ffffff';

alter table public.home_banners
  add column if not exists text_color text not null default 'dark';
