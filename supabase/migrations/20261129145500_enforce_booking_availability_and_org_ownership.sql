BEGIN;

DROP POLICY IF EXISTS "Users can request public services" ON public.bookings;

CREATE POLICY "Users can request public services"
  ON public.bookings FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = requester_id
    AND requester_id <> creator_id
    AND EXISTS (
      SELECT 1
      FROM public.services AS s
      JOIN public.creator_profiles AS cp ON cp.id = s.creator_profile_id
      WHERE s.id = bookings.service_id
        AND s.user_id = bookings.creator_id
        AND cp.user_id = bookings.creator_id
        AND s.visibility = 'public'::public.creator_visibility
        AND cp.visibility = 'public'::public.creator_visibility
        AND cp.availability IN (
          'available'::public.creator_availability,
          'limited'::public.creator_availability
        )
    )
  );

CREATE OR REPLACE FUNCTION public.create_booking(_service_id uuid, _message text)
RETURNS public.bookings
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  INSERT INTO public.bookings (requester_id, creator_id, service_id, message)
  SELECT auth.uid(), s.user_id, s.id, pg_catalog.btrim(_message)
  FROM public.services AS s
  JOIN public.creator_profiles AS cp ON cp.id = s.creator_profile_id
  WHERE s.id = _service_id
    AND s.visibility = 'public'::public.creator_visibility
    AND cp.visibility = 'public'::public.creator_visibility
    AND cp.availability IN (
      'available'::public.creator_availability,
      'limited'::public.creator_availability
    )
  RETURNING *
$function$;

REVOKE ALL ON FUNCTION public.create_booking(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_collaboration_organization_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     AND NEW.organization_id IS NOT NULL
     AND (
       auth.uid() IS NULL
       OR NOT EXISTS (
         SELECT 1
         FROM public.organizations AS o
         WHERE o.id = NEW.organization_id
           AND o.owner_id = auth.uid()
       )
     ) THEN
    RAISE EXCEPTION 'collaboration_organization_owner_mismatch'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS collaborations_validate_organization_owner
  ON public.collaborations;

CREATE TRIGGER collaborations_validate_organization_owner
  BEFORE UPDATE OF organization_id ON public.collaborations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_collaboration_organization_owner();

COMMIT;
