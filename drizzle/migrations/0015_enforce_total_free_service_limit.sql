CREATE OR REPLACE FUNCTION public.enforce_service_free_tier()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  service_count integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
    SELECT 1 FROM public.creator_profiles AS cp
    WHERE cp.id = NEW.creator_profile_id AND cp.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'service_owner_mismatch' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' OR OLD.user_id IS DISTINCT FROM NEW.user_id THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('service-items:' || NEW.user_id::text));
    SELECT pg_catalog.count(*) INTO service_count
    FROM public.services AS s
    WHERE s.user_id = NEW.user_id AND s.id <> NEW.id;
    IF service_count >= 3 THEN
      RAISE EXCEPTION 'service_free_limit_reached' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_service_free_tier() FROM PUBLIC, anon, authenticated;