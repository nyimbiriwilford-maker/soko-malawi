begin;

create table if not exists public.chat_states (
  user_id uuid not null references auth.users(id) on delete cascade,
  chat_key text not null,
  archived_at timestamptz,
  deleted_at timestamptz,
  primary key (user_id, chat_key)
);

alter table public.chat_states enable row level security;

drop policy if exists chat_states_select_own on public.chat_states;
create policy chat_states_select_own on public.chat_states
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists chat_states_insert_own on public.chat_states;
create policy chat_states_insert_own on public.chat_states
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists chat_states_update_own on public.chat_states;
create policy chat_states_update_own on public.chat_states
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists chat_states_delete_own on public.chat_states;
create policy chat_states_delete_own on public.chat_states
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on table public.chat_states from anon, public;
grant select, insert, update, delete on table public.chat_states to authenticated;

commit;
