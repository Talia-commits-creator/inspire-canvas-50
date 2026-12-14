CREATE OR REPLACE FUNCTION public.enforce_service_free_tier()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  published_count integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.creator_profiles AS cp
    WHERE cp.id = NEW.creator_profile_id AND cp.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'service_owner_mismatch' USING ERRCODE = '42501';
  END IF;

  IF NEW.visibility = 'public'::public.creator_visibility
     AND (TG_OP = 'INSERT' OR OLD.visibility IS DISTINCT FROM NEW.visibility OR OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('service-publish:' || NEW.user_id::text));
    SELECT pg_catalog.count(*) INTO published_count
    FROM public.services AS s
    WHERE s.user_id = NEW.user_id
      AND s.visibility = 'public'::public.creator_visibility
      AND s.id <> NEW.id;
    IF published_count >= 3 THEN
      RAISE EXCEPTION 'service_free_limit_reached' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS services_enforce_free_tier ON public.services;
CREATE TRIGGER services_enforce_free_tier
  BEFORE INSERT OR UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.enforce_service_free_tier();

CREATE OR REPLACE FUNCTION public.enforce_portfolio_free_tier()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  item_count integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.creator_profiles AS cp
    WHERE cp.id = NEW.creator_profile_id AND cp.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'portfolio_owner_mismatch' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('portfolio-items:' || NEW.user_id::text));
  SELECT pg_catalog.count(*) INTO item_count
  FROM public.portfolio_items AS i
  WHERE i.user_id = NEW.user_id;
  IF item_count >= 6 THEN
    RAISE EXCEPTION 'portfolio_free_limit_reached' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS portfolio_items_enforce_free_tier ON public.portfolio_items;
CREATE TRIGGER portfolio_items_enforce_free_tier
  BEFORE INSERT ON public.portfolio_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_portfolio_free_tier();

CREATE OR REPLACE FUNCTION public.enforce_featured_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.creator_profiles AS cp
    WHERE cp.id = NEW.creator_profile_id AND cp.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'portfolio_owner_mismatch' USING ERRCODE = '42501';
  END IF;

  -- Paid subscriptions are not active. Existing featured rows remain readable and editable,
  -- but a free account cannot newly feature an item through any insert or update path.
  IF NEW.is_featured AND (TG_OP = 'INSERT' OR OLD.is_featured IS DISTINCT FROM true) THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('portfolio-featured:' || NEW.user_id::text));
    RAISE EXCEPTION 'featured_portfolio_entitlement_required' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_booking_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  service_owner_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR NEW.requester_id IS DISTINCT FROM auth.uid()
     OR NEW.status IS DISTINCT FROM 'pending'::public.booking_status THEN
    RAISE EXCEPTION 'invalid_booking_request' USING ERRCODE = 'check_violation';
  END IF;

  SELECT s.user_id INTO service_owner_id
  FROM public.services AS s
  JOIN public.creator_profiles AS cp ON cp.id = s.creator_profile_id
  WHERE s.id = NEW.service_id
    AND s.visibility = 'public'::public.creator_visibility
    AND cp.visibility = 'public'::public.creator_visibility
    AND cp.availability IN ('available'::public.creator_availability, 'limited'::public.creator_availability);

  IF service_owner_id IS NULL
     OR NEW.creator_id IS DISTINCT FROM service_owner_id
     OR NEW.requester_id = service_owner_id THEN
    RAISE EXCEPTION 'invalid_booking_request' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS bookings_enforce_request ON public.bookings;
CREATE TRIGGER bookings_enforce_request
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_request();

DROP POLICY IF EXISTS "Users can request public services" ON public.bookings;
CREATE POLICY "Users can request public services"
  ON public.bookings FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = requester_id
    AND requester_id <> creator_id
    AND status = 'pending'::public.booking_status
    AND EXISTS (
      SELECT 1 FROM public.services AS s
      JOIN public.creator_profiles AS cp ON cp.id = s.creator_profile_id
      WHERE s.id = bookings.service_id
        AND s.user_id = bookings.creator_id
        AND cp.user_id = bookings.creator_id
        AND s.visibility = 'public'::public.creator_visibility
        AND cp.visibility = 'public'::public.creator_visibility
        AND cp.availability IN ('available'::public.creator_availability, 'limited'::public.creator_availability)
    )
  );

CREATE OR REPLACE FUNCTION public.enforce_booking_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
     OR NEW.creator_id IS DISTINCT FROM OLD.creator_id
     OR NEW.service_id IS DISTINCT FROM OLD.service_id
     OR NEW.message IS DISTINCT FROM OLD.message
     OR OLD.status IS DISTINCT FROM 'pending'::public.booking_status THEN
    RAISE EXCEPTION 'invalid_booking_update' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status = 'cancelled'::public.booking_status THEN
    IF auth.uid() IS DISTINCT FROM OLD.requester_id THEN
      RAISE EXCEPTION 'invalid_booking_update' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.status IN ('accepted'::public.booking_status, 'rejected'::public.booking_status) THEN
    IF auth.uid() IS DISTINCT FROM OLD.creator_id OR NOT EXISTS (
      SELECT 1 FROM public.services AS s
      WHERE s.id = OLD.service_id AND s.user_id = OLD.creator_id
    ) THEN
      RAISE EXCEPTION 'booking_creator_approval_required' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'invalid_booking_update' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.invite_collaboration_participant(
  _collaboration_id uuid,
  _invitee_id uuid,
  _role public.collaboration_participant_role
)
RETURNS public.collaboration_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  collaboration_row public.collaborations;
  invitation_row public.collaboration_invitations;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'collaboration_invitation_authentication_required' USING ERRCODE = '28000';
  END IF;

  SELECT c.* INTO collaboration_row
  FROM public.collaborations AS c
  WHERE c.id = _collaboration_id;

  IF NOT FOUND OR (
    collaboration_row.owner_id <> authenticated_user_id
    AND NOT public.is_admin()
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_not_authorized' USING ERRCODE = '42501';
  END IF;

  IF _invitee_id IS NULL OR _invitee_id = authenticated_user_id THEN
    RAISE EXCEPTION 'collaboration_invitation_invalid_invitee' USING ERRCODE = '22023';
  END IF;

  IF _role IS NULL OR _role NOT IN (
    'creator'::public.collaboration_participant_role,
    'client'::public.collaboration_participant_role,
    'organization'::public.collaboration_participant_role
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_invalid_role' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.collaboration_participants AS cp
    WHERE cp.collaboration_id = _collaboration_id AND cp.user_id = _invitee_id
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_user_already_participates' USING ERRCODE = '23505';
  END IF;

  IF _role = 'organization'::public.collaboration_participant_role THEN
    IF collaboration_row.organization_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.organizations AS o
      WHERE o.id = collaboration_row.organization_id AND o.owner_id = _invitee_id
    ) THEN
      RAISE EXCEPTION 'collaboration_invitation_organization_owner_required' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM public.user_roles AS ur
    WHERE ur.user_id = _invitee_id AND ur.role = _role::text::public.app_role
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_role_mismatch' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.collaboration_invitations AS ci
    WHERE ci.collaboration_id = _collaboration_id
      AND ci.invitee_id = _invitee_id
      AND ci.status = 'pending'
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_duplicate_pending' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.collaboration_invitations (
    collaboration_id, inviter_id, invitee_id, role
  ) VALUES (
    _collaboration_id, authenticated_user_id, _invitee_id, _role
  ) RETURNING * INTO invitation_row;

  RETURN invitation_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_service_free_tier() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_portfolio_free_tier() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_featured_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_booking_request() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invite_collaboration_participant(uuid, uuid, public.collaboration_participant_role) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.invite_collaboration_participant(uuid, uuid, public.collaboration_participant_role) TO authenticated;