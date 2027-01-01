-- Shop verification is separate from the owner's (seller) verification.
-- A request with shop_id verifies only that shop; without shop_id only the profile.
BEGIN;

ALTER TABLE public.verification_requests
  ADD COLUMN IF NOT EXISTS shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_verification_requests_shop ON public.verification_requests(shop_id);

-- A seller can only apply for their own shop
CREATE OR REPLACE FUNCTION public.check_verification_shop_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.shop_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.shops WHERE id = NEW.shop_id AND owner_id = NEW.seller_id
  ) THEN
    RAISE EXCEPTION 'You can only verify your own shop';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_verification_requests_shop_owner ON public.verification_requests;
CREATE TRIGGER trg_verification_requests_shop_owner
  BEFORE INSERT OR UPDATE OF shop_id, seller_id ON public.verification_requests
  FOR EACH ROW EXECUTE FUNCTION public.check_verification_shop_owner();

CREATE OR REPLACE FUNCTION public.sync_profile_from_verification_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_level text := 'seller';
  v_expiry timestamptz := NULL;
  v_days integer;
BEGIN
  -- Shop requests only ever touch that shop
  IF NEW.shop_id IS NOT NULL THEN
    IF NEW.status = 'approved' THEN
      UPDATE public.shops SET is_verified = true
      WHERE id = NEW.shop_id AND owner_id = NEW.seller_id;
    ELSIF TG_OP = 'UPDATE' AND OLD.status = 'approved' AND NEW.status <> 'approved' THEN
      UPDATE public.shops SET is_verified = false WHERE id = NEW.shop_id;
    END IF;
    RETURN NEW;
  END IF;

  IF to_regclass('public.profiles') IS NULL THEN RETURN NEW; END IF;

  SELECT t.code INTO v_level
  FROM public.verification_types t
  WHERE t.id = NEW.verification_type_id;

  SELECT verification_validity_days INTO v_days
  FROM public.verification_settings WHERE id = 1;

  IF NEW.status = 'approved' THEN
    IF v_days IS NOT NULL THEN
      v_expiry := COALESCE(NEW.reviewed_at, now()) + make_interval(days => v_days);
    END IF;
    UPDATE public.profiles SET
      is_verified = true,
      verification_status = 'approved',
      verification_level = COALESCE(v_level, 'seller'),
      verified_at = COALESCE(NEW.reviewed_at, now()),
      verified_by = NEW.reviewed_by,
      verification_expiry = v_expiry,
      rejection_reason = NULL,
      verification_request_id = NEW.id,
      updated_at = now()
    WHERE id = NEW.seller_id;


  ELSIF NEW.status = 'rejected' THEN
    UPDATE public.profiles SET
      is_verified = false,
      verification_status = 'rejected',
      verification_level = COALESCE(v_level, verification_level, 'none'),
      rejection_reason = COALESCE(NEW.rejection_reason, NEW.admin_note),
      verification_request_id = NEW.id,
      verified_at = NULL,
      verification_expiry = NULL,
      updated_at = now()
    WHERE id = NEW.seller_id;

  ELSIF NEW.status IN (
    'draft', 'submitted', 'payment_pending', 'payment_confirmed',
    'under_review', 'additional_info_required', 'expired', 'cancelled'
  ) THEN
    UPDATE public.profiles SET
      verification_status = NEW.status,
      verification_request_id = NEW.id,
      -- Keep badge only if previously approved and still valid; clear if this is the active request
      is_verified = CASE
        WHEN NEW.status IN ('expired', 'cancelled', 'rejected') THEN false
        WHEN COALESCE(is_verified, false) AND verification_status = 'approved' THEN true
        ELSE false
      END,
      rejection_reason = CASE
        WHEN NEW.status = 'additional_info_required' THEN NEW.additional_info_message
        ELSE rejection_reason
      END,
      updated_at = now()
    WHERE id = NEW.seller_id;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'sync_profile_from_verification_request: %', SQLERRM;
  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.start_verification_payment(text, text, text);
CREATE OR REPLACE FUNCTION public.start_verification_payment(
  p_payment_ref text,
  p_payment_method text DEFAULT 'pachangu',
  p_type_code text DEFAULT NULL,
  p_shop_id uuid DEFAULT NULL
)
RETURNS public.verification_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_settings public.verification_settings;
  v_type public.verification_types;
  v_existing public.verification_requests;
  v_row public.verification_requests;
  v_code text;
  v_expiry timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_settings FROM public.verification_settings WHERE id = 1;
  IF NOT FOUND OR COALESCE(v_settings.is_enabled, true) = false THEN
    RAISE EXCEPTION 'Verification is currently disabled';
  END IF;

  IF p_shop_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.shops WHERE id = p_shop_id AND owner_id = v_uid) THEN
      RAISE EXCEPTION 'You can only verify your own shop';
    END IF;
    IF EXISTS (SELECT 1 FROM public.shops WHERE id = p_shop_id AND COALESCE(is_verified, false)) THEN
      RAISE EXCEPTION 'This shop is already verified';
    END IF;
  END IF;

  -- Block if already approved on profile
  IF p_shop_id IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND COALESCE(is_verified, false) = true
      AND verification_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Account is already verified';
  END IF;

  -- Block open pipeline requests
  SELECT * INTO v_existing
  FROM public.verification_requests
  WHERE seller_id = v_uid
    AND shop_id IS NOT DISTINCT FROM p_shop_id
    AND status IN (
      'draft','submitted','payment_pending','payment_confirmed',
      'under_review','additional_info_required'
    )
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.status IN ('under_review', 'payment_confirmed', 'additional_info_required', 'submitted') THEN
      RAISE EXCEPTION 'You already have a verification request in progress (%).', v_existing.status;
    END IF;
    -- Reuse draft / payment_pending
    IF v_existing.status IN ('draft', 'payment_pending') THEN
      UPDATE public.verification_requests SET
        payment_ref = p_payment_ref,
        payment_method = COALESCE(p_payment_method, payment_method, 'pachangu'),
        status = 'payment_pending',
        amount_due = COALESCE(amount_due, v_settings.fee_amount),
        currency = COALESCE(currency, v_settings.fee_currency, 'MWK'),
        expires_at = now() + make_interval(days => v_settings.request_expiry_days),
        updated_at = now()
      WHERE id = v_existing.id
      RETURNING * INTO v_row;
      RETURN v_row;
    END IF;
  END IF;

  v_code := COALESCE(NULLIF(p_type_code, ''), v_settings.default_verification_type_code, 'seller');
  SELECT * INTO v_type FROM public.verification_types WHERE code = v_code AND is_active = true;
  IF NOT FOUND THEN
    SELECT * INTO v_type FROM public.verification_types WHERE is_active = true ORDER BY sort_order LIMIT 1;
  END IF;

  v_expiry := now() + make_interval(days => v_settings.request_expiry_days);

  INSERT INTO public.verification_requests (
    seller_id, shop_id, verification_type_id, status, payment_ref, payment_method,
    amount_due, amount_paid, currency, expires_at, submitted_at
  ) VALUES (
    v_uid,
    p_shop_id,
    v_type.id,
    'payment_pending',
    p_payment_ref,
    COALESCE(p_payment_method, 'pachangu'),
    COALESCE(v_type.default_fee_amount, v_settings.fee_amount),
    0,
    COALESCE(v_settings.fee_currency, 'MWK'),
    v_expiry,
    now()
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;
GRANT EXECUTE ON FUNCTION public.start_verification_payment(text, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_manual_verification_action(
  p_action text,
  p_seller_id uuid DEFAULT NULL,
  p_request_id uuid DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := lower(trim(coalesce(p_action, '')));
  v_req public.verification_requests;
  v_seller uuid;
  v_note text := COALESCE(NULLIF(trim(p_note), ''), 'Admin action');
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin only'; END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_req FROM public.verification_requests WHERE id = p_request_id;
    IF FOUND THEN v_seller := v_req.seller_id; END IF;
  END IF;
  v_seller := COALESCE(v_seller, p_seller_id);
  IF v_seller IS NULL THEN RAISE EXCEPTION 'seller_id or request_id required'; END IF;

  IF v_req.shop_id IS NOT NULL THEN
    UPDATE public.shops SET is_verified = (v_action IN ('approve', 'reactivate'))
    WHERE id = v_req.shop_id;
    UPDATE public.verification_requests SET
      status = CASE
        WHEN v_action IN ('approve', 'reactivate') THEN 'approved'
        WHEN v_action = 'reject' THEN 'rejected'
        WHEN v_action = 'suspend' THEN 'cancelled'
        ELSE 'expired' END,
      rejection_reason = CASE WHEN v_action = 'reject' THEN v_note ELSE rejection_reason END,
      admin_note = v_note,
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
    WHERE id = v_req.id;
    RETURN jsonb_build_object('ok', true, 'action', v_action, 'seller_id', v_seller,
      'request_id', v_req.id, 'shop_id', v_req.shop_id);
  END IF;

  IF v_action IN ('remove_badge', 'suspend') THEN
    UPDATE public.profiles SET
      is_verified = false,
      verification_status = CASE WHEN v_action = 'suspend' THEN 'suspended' ELSE 'removed' END,
      verified_at = NULL,
      rejection_reason = v_note,
      updated_at = now()
    WHERE id = v_seller;

    BEGIN
      IF to_regclass('public.shops') IS NOT NULL THEN
        UPDATE public.shops SET is_verified = false WHERE owner_id = v_seller;
      END IF;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;

    IF v_req.id IS NOT NULL THEN
      UPDATE public.verification_requests SET
        status = CASE WHEN v_action = 'suspend' THEN 'cancelled' ELSE status END,
        admin_note = v_note,
        updated_at = now()
      WHERE id = v_req.id;

      BEGIN
        INSERT INTO public.verification_status_events (request_id, from_status, to_status, actor_id, note, meta)
        VALUES (
          v_req.id,
          COALESCE(v_req.status, 'approved'),
          CASE WHEN v_action = 'suspend' THEN 'cancelled' ELSE COALESCE(v_req.status, 'approved') END,
          v_uid,
          v_note,
          jsonb_build_object('event', CASE WHEN v_action = 'suspend' THEN 'suspended' ELSE 'badge_removed' END, 'admin', true)
        );
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END IF;

  ELSIF v_action IN ('approve', 'reactivate') THEN
    UPDATE public.profiles SET
      is_verified = true,
      verification_status = 'approved',
      verified_at = COALESCE(verified_at, now()),
      verified_by = v_uid,
      rejection_reason = NULL,
      updated_at = now()
    WHERE id = v_seller;

    IF v_req.id IS NOT NULL THEN
      UPDATE public.verification_requests SET
        status = 'approved',
        admin_note = v_note,
        reviewed_by = v_uid,
        reviewed_at = COALESCE(reviewed_at, now()),
        updated_at = now()
      WHERE id = v_req.id;
      BEGIN
        INSERT INTO public.verification_status_events (request_id, from_status, to_status, actor_id, note, meta)
        VALUES (v_req.id, v_req.status, 'approved', v_uid, v_note, jsonb_build_object('event', v_action, 'admin', true));
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END IF;

  ELSIF v_action = 'reject' THEN
    UPDATE public.profiles SET
      is_verified = false,
      verification_status = 'rejected',
      rejection_reason = v_note,
      verified_at = NULL,
      updated_at = now()
    WHERE id = v_seller;

    IF v_req.id IS NOT NULL THEN
      UPDATE public.verification_requests SET
        status = 'rejected',
        rejection_reason = v_note,
        admin_note = v_note,
        reviewed_by = v_uid,
        reviewed_at = now(),
        updated_at = now()
      WHERE id = v_req.id;
    END IF;

  ELSIF v_action IN ('reverify', 'request_reverification') THEN
    UPDATE public.profiles SET
      is_verified = false,
      verification_status = 'reverification_required',
      rejection_reason = v_note,
      verified_at = NULL,
      updated_at = now()
    WHERE id = v_seller;

    BEGIN
      IF to_regclass('public.shops') IS NOT NULL THEN
        UPDATE public.shops SET is_verified = false WHERE owner_id = v_seller;
      END IF;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;

    IF v_req.id IS NOT NULL THEN
      UPDATE public.verification_requests SET
        status = 'expired',
        admin_note = v_note,
        updated_at = now()
      WHERE id = v_req.id;
    END IF;

  ELSE
    RAISE EXCEPTION 'Unknown action: %', p_action;
  END IF;

  -- Best-effort audit (table may not exist)
  BEGIN
    INSERT INTO public.verification_admin_audit (admin_id, action, entity_type, entity_id, note, meta)
    VALUES (
      v_uid,
      'manual_' || v_action,
      'seller',
      v_seller::text,
      v_note,
      jsonb_build_object('request_id', p_request_id)
    );
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'action', v_action,
    'seller_id', v_seller,
    'request_id', v_req.id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_scan_verification_anomalies()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_review_hours integer := 24;
  v_inserted integer := 0;
  v_hash text;
  r record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;

  SELECT COALESCE(review_period_hours, 24) INTO v_review_hours
    FROM public.verification_settings WHERE id = 1;
  IF v_review_hours IS NULL OR v_review_hours <= 0 THEN v_review_hours := 24; END IF;

  -- a) stuck_in_review: under_review beyond review window
  FOR r IN
    SELECT req.id, req.seller_id
    FROM public.verification_requests req
    WHERE req.status = 'under_review'
      AND COALESCE(req.under_review_at, req.updated_at) < now() - (v_review_hours || ' hours')::interval
      AND req.created_at > now() - interval '180 days'
  LOOP
    v_hash := md5('db|stuck_in_review|' || r.id::text);
    IF NOT EXISTS (
      SELECT 1 FROM public.verification_anomalies
      WHERE dedupe_hash = v_hash AND status IN ('open','acked')
    ) THEN
      INSERT INTO public.verification_anomalies (source, severity, category, message, request_id, seller_id, dedupe_hash, created_by)
      VALUES ('db', 'warning', 'stuck_in_review',
        'Request has been under review for longer than the configured review window.',
        r.id, r.seller_id, v_hash, v_uid);
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  -- b) payment_desync: payment_pending for long with no non-terminal payment row
  FOR r IN
    SELECT req.id, req.seller_id
    FROM public.verification_requests req
    WHERE req.status = 'payment_pending'
      AND req.updated_at < now() - interval '6 hours'
      AND NOT EXISTS (
        SELECT 1 FROM public.verification_payments p
        WHERE p.request_id = req.id
          AND p.payment_status IN ('pending','initiated','awaiting_confirmation','confirmed')
      )
      AND req.created_at > now() - interval '180 days'
  LOOP
    v_hash := md5('db|payment_desync|' || r.id::text);
    IF NOT EXISTS (
      SELECT 1 FROM public.verification_anomalies
      WHERE dedupe_hash = v_hash AND status IN ('open','acked')
    ) THEN
      INSERT INTO public.verification_anomalies (source, severity, category, message, request_id, seller_id, dedupe_hash, created_by)
      VALUES ('db', 'warning', 'payment_desync',
        'Payment pending but no active payment row found — payment may have been lost.',
        r.id, r.seller_id, v_hash, v_uid);
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  -- c) resolved_info_overdue: additional_info_required past deadline with no resubmit
  --    (NULL deadline = no deadline set → skip)
  FOR r IN
    SELECT req.id, req.seller_id
    FROM public.verification_requests req
    WHERE req.status = 'additional_info_required'
      AND req.additional_info_deadline_at IS NOT NULL
      AND req.additional_info_deadline_at < now()
      AND NOT EXISTS (
        SELECT 1 FROM public.verification_status_events ev
        WHERE ev.request_id = req.id
          AND ev.to_status = 'under_review'
          AND ev.created_at > req.additional_info_deadline_at
      )
      AND req.created_at > now() - interval '180 days'
  LOOP
    v_hash := md5('db|resolved_info_overdue|' || r.id::text);
    IF NOT EXISTS (
      SELECT 1 FROM public.verification_anomalies
      WHERE dedupe_hash = v_hash AND status IN ('open','acked')
    ) THEN
      INSERT INTO public.verification_anomalies (source, severity, category, message, request_id, seller_id, dedupe_hash, created_by)
      VALUES ('db', 'info', 'resolved_info_overdue',
        'Seller has not resubmitted after the additional-info deadline passed.',
        r.id, r.seller_id, v_hash, v_uid);
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  -- d) approved_without_sync: approved request but profile badge not synced
  FOR r IN
    SELECT req.id, req.seller_id
    FROM public.verification_requests req
    JOIN public.profiles pr ON pr.id = req.seller_id
    WHERE req.status = 'approved'
      AND COALESCE(pr.is_verified, false) = false
      AND req.shop_id IS NULL
      AND req.created_at > now() - interval '180 days'
  LOOP
    v_hash := md5('db|approved_without_sync|' || r.id::text);
    IF NOT EXISTS (
      SELECT 1 FROM public.verification_anomalies
      WHERE dedupe_hash = v_hash AND status IN ('open','acked')
    ) THEN
      INSERT INTO public.verification_anomalies (source, severity, category, message, request_id, seller_id, dedupe_hash, created_by)
      VALUES ('db', 'error', 'approved_without_sync',
        'Request is approved but the seller profile badge is not active (badge drift).',
        r.id, r.seller_id, v_hash, v_uid);
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  RETURN v_inserted;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
