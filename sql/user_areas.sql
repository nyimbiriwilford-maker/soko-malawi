-- Areas added by sellers. Run once in Supabase before deploying.
create table if not exists public.user_areas (
  district text not null,
  name text not null check (char_length(name) between 2 and 60),
  added_by uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (district, name)
);
alter table public.user_areas enable row level security;
create policy "read areas" on public.user_areas for select using (true);
create policy "add areas" on public.user_areas for insert to authenticated with check (added_by = auth.uid());
grant select on public.user_areas to anon, authenticated;
grant insert on public.user_areas to authenticated;
