-- DRAFT ONLY: apply only after 20261128093010_booking_cancelled_status.sql commits.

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
  ELSIF NEW.status NOT IN (
    'accepted'::public.booking_status,
    'rejected'::public.booking_status
  ) THEN
    RAISE EXCEPTION 'invalid_booking_update' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS "Requesters can cancel their own pending bookings"
  ON public.bookings;

CREATE POLICY "Requesters can cancel their own pending bookings"
  ON public.bookings FOR UPDATE TO authenticated
  USING (
    auth.uid() = requester_id
    AND status = 'pending'::public.booking_status
  )
  WITH CHECK (
    auth.uid() = requester_id
    AND status = 'cancelled'::public.booking_status
  );

CREATE OR REPLACE FUNCTION public.cancel_booking(_booking_id uuid)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  authenticated_requester_id uuid := auth.uid();
  cancelled_booking public.bookings;
BEGIN
  IF authenticated_requester_id IS NULL THEN
    RAISE EXCEPTION 'booking_session_required'
      USING ERRCODE = '28000';
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled'::public.booking_status
  WHERE id = _booking_id
    AND requester_id = authenticated_requester_id
    AND status = 'pending'::public.booking_status
  RETURNING * INTO cancelled_booking;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_cancellable'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN cancelled_booking;
END;
$function$;

REVOKE ALL ON FUNCTION public.cancel_booking(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated;
