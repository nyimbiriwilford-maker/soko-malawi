begin;
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() in (a, b) and exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b)
       or (blocker_id = b and blocked_id = a));
$$;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

drop policy if exists messages_block_guard on public.messages;
drop policy if exists messages_reject_blocked_pairs on public.messages;
create policy messages_block_guard on public.messages
  as restrictive for insert to authenticated
  with check (not public.is_blocked_between(from_user, to_user));

drop policy if exists call_offers_block_guard on public.call_offers;
drop policy if exists call_offers_reject_blocked_pairs on public.call_offers;
create policy call_offers_block_guard on public.call_offers
  as restrictive for insert to authenticated
  with check (not public.is_blocked_between(caller_id, callee_id));

drop policy if exists user_blocks_admin_select on public.user_blocks;
drop policy if exists user_blocks_select_own on public.user_blocks;
create policy user_blocks_select_own on public.user_blocks
  for select to authenticated
  using (blocker_id = auth.uid() or public.is_admin());
commit;
