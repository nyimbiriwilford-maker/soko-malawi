begin;

alter table public.profiles
  add column if not exists show_online boolean not null default true;

update public.profiles
set show_online = true
where show_online is null;

alter table public.profiles
  alter column show_online set default true,
  alter column show_online set not null;

grant select (show_online), update (show_online)
  on public.profiles to authenticated;

commit;
