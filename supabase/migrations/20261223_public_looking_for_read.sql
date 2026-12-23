-- Public (logged-out) read access for Looking For requests.
-- REVIEW BEFORE APPLYING. This migration is not executed by the app or build.
--
-- Goal: visitors can view requests, but cannot post/offer/chat/call.
-- Writes stay authenticated-only (existing insert/update/delete policies).

begin;

-- 0) Preflight: anon SELECT policies on listings/shops/services/etc. call
--    public.is_admin(), which reads profiles.role. It must stay SECURITY
--    DEFINER, otherwise revoking anon column SELECT on profiles breaks them.
DO $$
DECLARE v_secdef boolean;
BEGIN
  SELECT p.prosecdef INTO v_secdef
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'is_admin'
    AND pg_get_function_identity_arguments(p.oid) = ''
  LIMIT 1;

  IF v_secdef IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'public.is_admin() must exist and be SECURITY DEFINER before revoking anon SELECT on profiles';
  END IF;
END $$;

-- 0b) Preflight: a PUBLIC SELECT grant would override column-level grants,
--     leaving email/phone readable. Resolve it before applying this migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name IN ('profiles', 'buyer_requests')
      AND grantee = 'PUBLIC'
      AND privilege_type = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'PUBLIC has SELECT on profiles/buyer_requests; revoke it and grant to authenticated/service_role first';
  END IF;
END $$;

-- 1) buyer_requests: anon may read only open, unexpired requests.
ALTER TABLE public.buyer_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "buyer_requests_select_public" ON public.buyer_requests;
CREATE POLICY "buyer_requests_select_public" ON public.buyer_requests
  FOR SELECT TO anon
  USING (
    status IS DISTINCT FROM 'fulfilled'
    AND (expires_at IS NULL OR expires_at > now())
  );

-- 2) Column-level SELECT for anon: only columns the public UI reads.
--    Never grant contact/PII columns. Table-level SELECT is revoked first,
--    because a table grant would override column grants.
REVOKE SELECT ON public.buyer_requests FROM anon;
GRANT SELECT (
  id, title, description, category, city, cities, created_at, budget,
  offer_count, view_count, urgency, image_url, image_urls, expires_at,
  duration_days, detected_city, lat, lng, user_id, status
) ON public.buyer_requests TO anon;

-- 3) profiles is joined for buyer name / avatar / verified tick.
--    Keep anon reads for public pages, but remove email + phone exposure.
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT (
  id, full_name, avatar_url, is_verified, account_type, city,
  avg_response_seconds, response_sample_count, fast_responder
) ON public.profiles TO anon;

commit;

-- ROLLBACK (run only if needed; restores pre-migration anon access and
-- re-exposes profiles.email/phone):
-- begin;
-- drop policy if exists "buyer_requests_select_public" on public.buyer_requests;
-- grant select on public.buyer_requests to anon;
-- grant select on public.profiles to anon;
-- commit;
--
-- To keep requests public but undo only the profiles restriction, run just:
--   grant select on public.profiles to anon;
-- (this also re-exposes email/phone).
