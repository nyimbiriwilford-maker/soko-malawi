-- 00_preflight.sql
-- READ-ONLY. Run this first and paste the output back.
-- No app code, schema or data is changed by this file.

-- 1. Column names/types for messages and orders.
select table_name, ordinal_position, column_name, data_type, udt_name,
       is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('messages', 'orders')
order by table_name, ordinal_position;

-- 2. Live RLS policies on messages, orders, shops, profiles.
select tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('messages', 'orders', 'shops', 'profiles')
order by tablename, policyname;

-- 3. Live triggers on messages, orders, shops, profiles.
select event_object_table, trigger_name, action_timing, event_manipulation,
       action_statement
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('messages', 'orders', 'shops', 'profiles')
order by event_object_table, trigger_name;

-- 4. Live trigger functions (to read the existing guards before adding any).
select n.nspname as schema, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('guard_profile_verification', 'profiles_verification_guard',
                    'prevent_profile_privilege_escalation')
order by p.proname;
