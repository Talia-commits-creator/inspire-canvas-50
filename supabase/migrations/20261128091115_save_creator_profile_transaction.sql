-- DRAFT ONLY: review this migration before applying it to Supabase.

CREATE OR REPLACE FUNCTION public.save_creator_profile(
  _creator_name text,
  _headline text,
  _about text,
  _primary_category_id uuid,
  _location text,
  _availability public.creator_availability,
  _experience_level public.creator_experience,
  _years_experience smallint,
  _website text,
  _links jsonb,
  _visibility public.creator_visibility,
  _category_ids uuid[],
  _skill_ids uuid[]
)
RETURNS public.creator_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  normalized_headline text;
  saved_profile public.creator_profiles;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'creator_profile_authentication_required'
      USING ERRCODE = '28000';
  END IF;

  normalized_headline := pg_catalog.regexp_replace(
    COALESCE(_headline, ''),
    '^[[:space:]]+|[[:space:]]+$',
    '',
    'g'
  );
  IF _headline IS NULL
     OR pg_catalog.char_length(normalized_headline) NOT BETWEEN 3 AND 90 THEN
    RAISE EXCEPTION 'creator_headline_length'
      USING ERRCODE = 'check_violation';
  END IF;

  IF _category_ids IS NULL OR _skill_ids IS NULL THEN
    RAISE EXCEPTION 'creator_profile_category_ids_required'
      USING ERRCODE = '22004';
  END IF;

  IF (
    SELECT pg_catalog.count(DISTINCT requested.category_id)
    FROM pg_catalog.unnest(_category_ids) AS requested(category_id)
  ) > 5 THEN
    RAISE EXCEPTION 'creator_profile_category_limit_exceeded'
      USING ERRCODE = '22023';
  END IF;

  IF (
    SELECT pg_catalog.count(DISTINCT requested.skill_id)
    FROM pg_catalog.unnest(_skill_ids) AS requested(skill_id)
  ) > 12 THEN
    RAISE EXCEPTION 'creator_profile_skill_limit_exceeded'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(_category_ids) AS requested(category_id)
    WHERE requested.category_id IS NULL
  ) THEN
    RAISE EXCEPTION 'creator_profile_invalid_category_ids'
      USING ERRCODE = '22004';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(_skill_ids) AS requested(skill_id)
    WHERE requested.skill_id IS NULL
  ) THEN
    RAISE EXCEPTION 'creator_profile_invalid_skill_ids'
      USING ERRCODE = '22004';
  END IF;

  INSERT INTO public.creator_profiles AS existing_profile (
    user_id,
    creator_name,
    headline,
    about,
    primary_category_id,
    location,
    availability,
    experience_level,
    years_experience,
    website,
    links,
    visibility
  )
  VALUES (
    authenticated_user_id,
    _creator_name,
    normalized_headline,
    _about,
    _primary_category_id,
    _location,
    _availability,
    _experience_level,
    _years_experience,
    _website,
    _links,
    _visibility
  )
  ON CONFLICT (user_id) DO UPDATE
  SET creator_name = EXCLUDED.creator_name,
      headline = EXCLUDED.headline,
      about = EXCLUDED.about,
      primary_category_id = EXCLUDED.primary_category_id,
      location = EXCLUDED.location,
      availability = EXCLUDED.availability,
      experience_level = EXCLUDED.experience_level,
      years_experience = EXCLUDED.years_experience,
      website = EXCLUDED.website,
      links = EXCLUDED.links,
      visibility = EXCLUDED.visibility
  WHERE existing_profile.user_id = authenticated_user_id
  RETURNING * INTO saved_profile;

  IF NOT FOUND OR saved_profile.user_id <> authenticated_user_id THEN
    RAISE EXCEPTION 'creator_profile_owner_mismatch'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.creator_profile_categories
  WHERE creator_profile_id = saved_profile.id;

  -- The link-table foreign keys validate category and skill existence without
  -- requiring reads of inactive catalog rows hidden by their SELECT policies.
  INSERT INTO public.creator_profile_categories (creator_profile_id, category_id)
  SELECT saved_profile.id, selected.category_id
  FROM (
    SELECT DISTINCT requested.category_id
    FROM pg_catalog.unnest(_category_ids) AS requested(category_id)
  ) AS selected;

  DELETE FROM public.creator_profile_skills
  WHERE creator_profile_id = saved_profile.id;

  INSERT INTO public.creator_profile_skills (creator_profile_id, skill_id)
  SELECT saved_profile.id, selected.skill_id
  FROM (
    SELECT DISTINCT requested.skill_id
    FROM pg_catalog.unnest(_skill_ids) AS requested(skill_id)
  ) AS selected;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (authenticated_user_id, 'creator'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN saved_profile;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_creator_profile(
  text,
  text,
  text,
  uuid,
  text,
  public.creator_availability,
  public.creator_experience,
  smallint,
  text,
  jsonb,
  public.creator_visibility,
  uuid[],
  uuid[]
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_creator_profile(
  text,
  text,
  text,
  uuid,
  text,
  public.creator_availability,
  public.creator_experience,
  smallint,
  text,
  jsonb,
  public.creator_visibility,
  uuid[],
  uuid[]
) TO authenticated;

REVOKE INSERT, UPDATE ON TABLE public.creator_profiles FROM authenticated;
REVOKE INSERT, DELETE ON TABLE public.creator_profile_categories FROM authenticated;
REVOKE INSERT, DELETE ON TABLE public.creator_profile_skills FROM authenticated;
