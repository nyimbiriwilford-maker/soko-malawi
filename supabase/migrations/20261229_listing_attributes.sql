begin;

alter table public.listings
  add column if not exists attributes jsonb not null default '{}'::jsonb;

alter table public.listings
  drop constraint if exists listings_attributes_is_object;
alter table public.listings
  add constraint listings_attributes_is_object
  check (jsonb_typeof(attributes) = 'object');

alter table public.listings
  alter column price type bigint,
  alter column flash_sale_price type bigint;

alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings
  add constraint listings_status_check
  check (status in ('draft','published','sold','expired','inactive'));
alter table public.listings alter column status set default 'draft';

commit;
