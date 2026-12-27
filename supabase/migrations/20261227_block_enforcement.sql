CREATE OR REPLACE FUNCTION public.is_blocked_between(a uuid, b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL
      OR a IS NULL
      OR b IS NULL
      OR (auth.uid() <> a AND auth.uid() <> b)
    THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.user_blocks AS blocks
      WHERE (blocks.blocker_id = a AND blocks.blocked_id = b)
         OR (blocks.blocker_id = b AND blocks.blocked_id = a)
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_blocked_between(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "messages_reject_blocked_pairs" ON public.messages;
CREATE POLICY "messages_reject_blocked_pairs" ON public.messages
  AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (NOT public.is_blocked_between(from_user, to_user));

DROP POLICY IF EXISTS "call_offers_reject_blocked_pairs" ON public.call_offers;
CREATE POLICY "call_offers_reject_blocked_pairs" ON public.call_offers
  AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (NOT public.is_blocked_between(caller_id, callee_id));
