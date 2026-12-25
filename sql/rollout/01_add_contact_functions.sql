-- 01_add_contact_functions.sql
-- ADDITIVE ONLY. Run sql/rollout/00_preflight.sql first and read its output.
--
-- This file is safe to run while the current live app code is deployed:
--   * it only creates functions, grants, one BEFORE UPDATE profiles guard and
--     one BEFORE INSERT/UPDATE messages trigger;
--   * the messages trigger pins from_user/sender_id to auth.uid(), which is
--     exactly what the current send paths already write;
--   * it never drops an existing policy, trigger or function, and never revokes
--     a table/column privilege;
--   * it does not touch profiles_verification_guard / guard_profile_verification().
--
-- New guards gate on current_user IN ('authenticated','anon') (the same check
-- the live verification guard uses), NOT on auth.uid(), so SECURITY DEFINER
-- functions and internal triggers (current_user = function owner) are skipped.
--
-- Nothing here is applied by running this file in a review; wrap in the
-- transaction below when you actually apply it.

begin;

-- ============================================================
-- 1. OWNER-ONLY READ HELPERS
-- ============================================================

create or replace function public.get_my_contact()
returns table (email text, phone text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.email, p.phone
  from public.profiles p
  where p.id = auth.uid()
$$;

create or replace function public.get_my_profile_private()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'role', p.role,
    'is_disabled', p.is_disabled,
    'onboarded', p.onboarded,
    'onboarding_skipped', p.onboarding_skipped,
    'last_login_at', p.last_login_at,
    'referral_code', p.referral_code,
    'profile_completion_pct', p.profile_completion_pct,
    'verification_status', p.verification_status,
    'verification_level', p.verification_level,
    'verified_at', p.verified_at,
    'verified_by', p.verified_by,
    'verification_expiry', p.verification_expiry,
    'rejection_reason', p.rejection_reason,
    'verification_request_id', p.verification_request_id
  )
  from public.profiles p
  where p.id = auth.uid()
$$;

-- ============================================================
-- 2. CONTACT VISIBILITY
-- ============================================================
-- Phone of owner O is visible only to:
--   * O
--   * an admin
--   * a party of an accepted-or-later order (seller side includes the shop owner)
--   * a viewer O has replied to in a chat (message from_user = O, to_user = viewer)
-- The viewer is always auth.uid(), never a parameter.

create or replace function public.get_authorized_phone(p_user_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer uuid := auth.uid();
  v_phone  text;
begin
  if v_viewer is null or p_user_id is null then
    return null;
  end if;

  if v_viewer = p_user_id or public.is_admin() then
    select p.phone into v_phone from public.profiles p where p.id = p_user_id;
    return v_phone;
  end if;

  if exists (
    select 1
    from public.orders o
    left join public.shops s on s.id = o.shop_id
    where o.accepted_at is not null
      and o.status in ('accepted','dispatched','delivered','rated')
      and (
        (o.buyer_id = p_user_id and (o.seller_id = v_viewer or s.owner_id = v_viewer))
        or
        (o.buyer_id = v_viewer and (o.seller_id = p_user_id or s.owner_id = p_user_id))
      )
  ) then
    select p.phone into v_phone from public.profiles p where p.id = p_user_id;
    return v_phone;
  end if;

  if exists (
    select 1
    from public.messages m
    where m.from_user = p_user_id
      and m.to_user = v_viewer
  ) then
    select p.phone into v_phone from public.profiles p where p.id = p_user_id;
    return v_phone;
  end if;

  return null;
end;
$$;

create or replace function public.get_order_counterpart_phone(p_order_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner  uuid;
  v_phone  text;
begin
  if v_viewer is null or p_order_id is null then
    return null;
  end if;

  select case
           when o.buyer_id = v_viewer then coalesce(o.seller_id, s.owner_id)
           when o.seller_id = v_viewer or s.owner_id = v_viewer then o.buyer_id
           else null
         end
  into v_owner
  from public.orders o
  left join public.shops s on s.id = o.shop_id
  where o.id = p_order_id
    and o.accepted_at is not null
    and o.status in ('accepted','dispatched','delivered','rated');

  if v_owner is null then
    return null;
  end if;

  select p.phone into v_phone from public.profiles p where p.id = v_owner;
  return v_phone;
end;
$$;

-- ============================================================
-- 3. ADMIN READ HELPER
-- ============================================================

create or replace function public.admin_profile_private(p_ids uuid[])
returns table (id uuid, details jsonb)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorized';
  end if;

  return query
  select p.id,
         jsonb_build_object(
           'email', p.email,
           'phone', p.phone,
           'role', p.role,
           'is_disabled', p.is_disabled,
           'onboarded', p.onboarded,
           'onboarding_skipped', p.onboarding_skipped,
           'last_login_at', p.last_login_at,
           'referral_code', p.referral_code,
           'profile_completion_pct', p.profile_completion_pct,
           'verification_status', p.verification_status,
           'verification_level', p.verification_level,
           'verified_at', p.verified_at,
           'verified_by', p.verified_by,
           'verification_expiry', p.verification_expiry,
           'rejection_reason', p.rejection_reason,
           'verification_request_id', p.verification_request_id
         )
  from public.profiles p
  where p.id = any(p_ids);
end;
$$;

-- ============================================================
-- 4. OWNER WRITES (replace the client upserts in rollout 2)
-- ============================================================
-- SECURITY DEFINER, so the live verification guard and the new private-field
-- guard below both see current_user = function owner and stay out of the way.

create or replace function public.save_my_profile(
  p_full_name text,
  p_city text,
  p_phone text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;

  insert into public.profiles as p
    (id, full_name, city, phone, email, updated_at)
  values
    (v_uid, p_full_name, p_city, v_phone, v_email, now())
  on conflict (id) do update
    set full_name = excluded.full_name,
        city      = excluded.city,
        phone     = excluded.phone,
        updated_at = now();

  return jsonb_build_object(
    'id', v_uid,
    'full_name', p_full_name,
    'city', p_city,
    'phone', v_phone
  );
end;
$$;

create or replace function public.touch_my_session()
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set last_seen = now(),
      last_login_at = now()
  where id = auth.uid();
end;
$$;

-- ============================================================
-- 5. PROFILES PRIVATE-FIELD GUARD (does not replace the live guard)
-- ============================================================
-- UPDATE only. It reverts to OLD, so it can never produce a value that a
-- column default or CHECK constraint rejects. It deliberately does not touch
-- role, is_verified or verification_* (profiles_verification_guard owns those)
-- and does not touch phone (the owner may edit it).
-- INSERT is not guarded here; closing that needs revoking INSERT in rollout 3.

create or replace function public.guard_profile_private_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  new.email         := old.email;
  new.last_login_at := old.last_login_at;
  new.referral_code := old.referral_code;
  return new;
end;
$$;

drop trigger if exists profiles_private_fields_guard on public.profiles;
create trigger profiles_private_fields_guard
  before update on public.profiles
  for each row
  execute function public.guard_profile_private_fields();

-- ============================================================
-- 6. MESSAGES: PIN AUTHORED FIELDS
-- ============================================================
-- from_user/to_user are what the app sends (src/pages/Chat.jsx:1588,
-- src/utils/sendMessageReply.js:45). sender_id is pinned too when the live
-- table has it (the preflight shows the columns).
-- The policy is left untouched: the trigger is the enforcement and does not
-- depend on the live policy name.

create or replace function public.pin_message_authored_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if tg_op = 'INSERT' then
    new.from_user := auth.uid();
    if to_jsonb(new) ? 'sender_id' then
      new := jsonb_populate_record(new, jsonb_build_object('sender_id', auth.uid()));
    end if;
  else
    new.from_user := old.from_user;
    new.to_user   := old.to_user;
    if to_jsonb(new) ? 'sender_id' then
      new := jsonb_populate_record(new, jsonb_build_object('sender_id', to_jsonb(old) -> 'sender_id'));
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_messages_pin_authored on public.messages;
create trigger trg_messages_pin_authored
  before insert or update on public.messages
  for each row
  execute function public.pin_message_authored_fields();

-- ============================================================
-- 7. EXECUTE PRIVILEGES
-- ============================================================

revoke all on function public.get_my_contact() from public;
revoke all on function public.get_my_profile_private() from public;
revoke all on function public.get_authorized_phone(uuid) from public;
revoke all on function public.get_order_counterpart_phone(uuid) from public;
revoke all on function public.admin_profile_private(uuid[]) from public;
revoke all on function public.save_my_profile(text, text, text) from public;
revoke all on function public.touch_my_session() from public;

grant execute on function public.get_my_contact() to authenticated, service_role;
grant execute on function public.get_my_profile_private() to authenticated, service_role;
grant execute on function public.get_authorized_phone(uuid) to authenticated, service_role;
grant execute on function public.get_order_counterpart_phone(uuid) to authenticated, service_role;
grant execute on function public.admin_profile_private(uuid[]) to authenticated, service_role;
grant execute on function public.save_my_profile(text, text, text) to authenticated, service_role;
grant execute on function public.touch_my_session() to authenticated, service_role;

commit;

-- ============================================================
-- ROLLBACK (run only if file 1 must be undone)
-- ============================================================
-- begin;
-- drop trigger if exists trg_messages_pin_authored on public.messages;
-- drop function if exists public.pin_message_authored_fields();
-- drop trigger if exists profiles_private_fields_guard on public.profiles;
-- drop function if exists public.guard_profile_private_fields();
-- drop function if exists public.touch_my_session();
-- drop function if exists public.save_my_profile(text, text, text);
-- drop function if exists public.admin_profile_private(uuid[]);
-- drop function if exists public.get_order_counterpart_phone(uuid);
-- drop function if exists public.get_authorized_phone(uuid);
-- drop function if exists public.get_my_profile_private();
-- drop function if exists public.get_my_contact();
-- commit;
-- Note: profiles_verification_guard / guard_profile_verification() is not
-- touched by this file, so the rollback leaves it in place.

-- ============================================================
-- TESTS (separate transaction; ENDS IN ROLLBACK so nothing is kept)
-- ============================================================
-- Fill the three UUIDs with real test accounts. The block asserts, then rolls
-- back all writes.
--
-- begin;
-- select set_config('request.jwt.claims',
--   json_build_object('sub', '00000000-0000-0000-0000-00000000000a',
--                     'role', 'authenticated')::text, true);
-- set local role authenticated;
--
-- -- owner reads own contact
-- do $$ begin
--   if not exists (select 1 from public.get_my_contact()) then
--     raise exception 'get_my_contact returned nothing for the owner';
--   end if;
-- end $$;
--
-- -- non-admin cannot read a stranger's phone without an order/reply
-- do $$ begin
--   if public.get_authorized_phone('00000000-0000-0000-0000-00000000000b') is not null then
--     raise exception 'stranger phone leaked';
--   end if;
-- end $$;
--
-- -- a client cannot rewrite email or last_login_at on the own row
-- update public.profiles
--   set email = 'attacker@example.test', last_login_at = now()
--   where id = '00000000-0000-0000-0000-00000000000a';
-- do $$ begin
--   if exists (select 1 from public.profiles
--              where id = '00000000-0000-0000-0000-00000000000a'
--                and email = 'attacker@example.test') then
--     raise exception 'email was not protected';
--   end if;
-- end $$;
--
-- -- a client cannot forge from_user on a message
-- insert into public.messages (from_user, to_user, body)
-- values ('00000000-0000-0000-0000-00000000000b',
--         '00000000-0000-0000-0000-00000000000a', 'forged');
-- do $$ begin
--   if exists (select 1 from public.messages
--              where body = 'forged'
--                and from_user = '00000000-0000-0000-0000-00000000000b') then
--     raise exception 'from_user was not pinned';
--   end if;
-- end $$;
--
-- rollback;
