CREATE OR REPLACE FUNCTION public.get_public_profile(_username text)
RETURNS TABLE (
  username text,
  display_name text,
  avatar_url text,
  bio text,
  location text,
  website text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.username, p.display_name, p.avatar_url, p.bio, p.location, p.website, p.created_at
  FROM public.profiles p
  WHERE pg_catalog.lower(p.username) = pg_catalog.lower(pg_catalog.btrim(_username))
    AND EXISTS (
      SELECT 1
      FROM public.creator_profiles c
      WHERE c.user_id = p.id
        AND c.visibility = 'public'::public.creator_visibility
    )
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_public_profile(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_profile(text) TO anon, authenticated;
