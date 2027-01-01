create table if not exists public.support_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  from_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_user_idx on public.support_messages (user_id, created_at);
alter table public.support_messages enable row level security;
revoke all on public.support_messages from anon, authenticated;
grant select on public.support_messages to authenticated;
grant insert (user_id, from_admin, body) on public.support_messages to authenticated;
drop policy if exists support_read on public.support_messages;
create policy support_read on public.support_messages for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists support_write on public.support_messages;
create policy support_write on public.support_messages for insert to authenticated
  with check ((user_id = auth.uid() and from_admin = false) or (public.is_admin() and from_admin = true));
