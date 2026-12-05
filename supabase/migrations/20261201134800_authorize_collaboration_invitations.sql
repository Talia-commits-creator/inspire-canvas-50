-- Depends on the collaboration foundation and
-- 20261129145500_enforce_booking_availability_and_org_ownership.sql.
-- Invitation membership changes are RPC-only; pending invitations grant no access.

BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.collaborations') IS NULL
     OR pg_catalog.to_regclass('public.collaboration_participants') IS NULL THEN
    RAISE EXCEPTION 'collaboration_foundation_required';
  END IF;

  IF pg_catalog.to_regclass('public.collaboration_invitations') IS NOT NULL THEN
    RAISE EXCEPTION 'collaboration_invitations_already_exists_review_live_schema';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.invite_collaboration_participant(uuid,uuid,public.collaboration_participant_role)'
     ) IS NOT NULL
     OR pg_catalog.to_regprocedure(
       'public.respond_to_collaboration_invitation(uuid,text)'
     ) IS NOT NULL
     OR pg_catalog.to_regprocedure(
       'public.remove_collaboration_participant(uuid,uuid)'
     ) IS NOT NULL THEN
    RAISE EXCEPTION 'collaboration_invitation_functions_already_exist_review_live_schema';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.enforce_collaboration_organization_owner()'
     ) IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_trigger AS t
       JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
       JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relname = 'collaborations'
         AND t.tgname = 'collaborations_validate_organization_owner'
         AND NOT t.tgisinternal
     ) THEN
    RAISE EXCEPTION 'organization_owner_validation_migration_required';
  END IF;
END;
$preflight$;

CREATE TABLE public.collaboration_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id uuid NOT NULL REFERENCES public.collaborations(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.collaboration_participant_role NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT collaboration_invitations_distinct_users
    CHECK (inviter_id <> invitee_id),
  CONSTRAINT collaboration_invitations_non_privileged_role
    CHECK (role IN (
      'creator'::public.collaboration_participant_role,
      'client'::public.collaboration_participant_role,
      'organization'::public.collaboration_participant_role
    )),
  CONSTRAINT collaboration_invitations_valid_status
    CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked')),
  CONSTRAINT collaboration_invitations_response_timestamp
    CHECK (
      (status = 'pending' AND responded_at IS NULL)
      OR (status <> 'pending' AND responded_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX collaboration_invitations_one_pending_per_user
  ON public.collaboration_invitations (collaboration_id, invitee_id)
  WHERE status = 'pending';

CREATE INDEX collaboration_invitations_invitee_idx
  ON public.collaboration_invitations (invitee_id, created_at DESC);

CREATE INDEX collaboration_invitations_collaboration_idx
  ON public.collaboration_invitations (collaboration_id, created_at DESC);

ALTER TABLE public.collaboration_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collaboration_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.collaboration_invitations TO authenticated;

CREATE OR REPLACE FUNCTION public.is_collaboration_participant(_collaboration_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.collaboration_participants AS cp
    WHERE cp.collaboration_id = _collaboration_id
      AND cp.user_id = auth.uid()
  )
$function$;

REVOKE ALL ON FUNCTION public.is_collaboration_participant(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_collaboration_participant(uuid)
  TO authenticated;

DROP POLICY IF EXISTS "Participants can view their collaborations"
  ON public.collaborations;
CREATE POLICY "Participants can view their collaborations"
  ON public.collaborations FOR SELECT TO authenticated
  USING (public.is_collaboration_participant(id));

DROP POLICY IF EXISTS collaboration_membership_select_guard
  ON public.collaborations;
CREATE POLICY collaboration_membership_select_guard
  ON public.collaborations AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_collaboration_participant(id));

DROP POLICY IF EXISTS "Owners can update their collaborations"
  ON public.collaborations;
CREATE POLICY "Owners can update their collaborations"
  ON public.collaborations FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS collaboration_owner_update_guard
  ON public.collaborations;
CREATE POLICY collaboration_owner_update_guard
  ON public.collaborations AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can create their own collaborations"
  ON public.collaborations;
REVOKE INSERT, DELETE ON public.collaborations FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Owners can add collaboration participants"
  ON public.collaboration_participants;
DROP POLICY IF EXISTS "Participants can view collaboration participants"
  ON public.collaboration_participants;
CREATE POLICY "Participants can view collaboration participants"
  ON public.collaboration_participants FOR SELECT TO authenticated
  USING (public.is_collaboration_participant(collaboration_id));

DROP POLICY IF EXISTS collaboration_participants_membership_guard
  ON public.collaboration_participants;
CREATE POLICY collaboration_participants_membership_guard
  ON public.collaboration_participants AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.is_collaboration_participant(collaboration_id));

REVOKE INSERT, UPDATE, DELETE
  ON public.collaboration_participants
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.collaboration_participants TO authenticated;

CREATE POLICY collaboration_invitations_related_users_read
  ON public.collaboration_invitations FOR SELECT TO authenticated
  USING (
    invitee_id = auth.uid()
    OR public.is_collaboration_participant(collaboration_id)
  );

CREATE OR REPLACE FUNCTION public.create_collaboration_from_booking(
  _booking_id uuid,
  _title text,
  _description text DEFAULT NULL
)
RETURNS public.collaborations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  booking_row public.bookings;
  collaboration_row public.collaborations;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'authentication_required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT b.* INTO booking_row
  FROM public.bookings AS b
  WHERE b.id = _booking_id
    AND b.status = 'accepted'::public.booking_status
    AND (
      b.requester_id = authenticated_user_id
      OR b.creator_id = authenticated_user_id
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'collaboration_requires_accepted_booking'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.collaborations (
    owner_id,
    source_booking_id,
    title,
    description,
    status
  )
  VALUES (
    authenticated_user_id,
    booking_row.id,
    pg_catalog.btrim(_title),
    NULLIF(pg_catalog.btrim(_description), ''),
    'active'::public.collaboration_status
  )
  RETURNING * INTO collaboration_row;

  INSERT INTO public.collaboration_participants (collaboration_id, user_id, role)
  VALUES
    (
      collaboration_row.id,
      booking_row.requester_id,
      'client'::public.collaboration_participant_role
    ),
    (
      collaboration_row.id,
      booking_row.creator_id,
      'creator'::public.collaboration_participant_role
    );

  RETURN collaboration_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_collaboration_from_booking(uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_collaboration_from_booking(uuid, text, text)
  TO authenticated;

CREATE FUNCTION public.invite_collaboration_participant(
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
    RAISE EXCEPTION 'collaboration_invitation_authentication_required'
      USING ERRCODE = '28000';
  END IF;

  IF NOT public.is_collaboration_participant(_collaboration_id) THEN
    RAISE EXCEPTION 'collaboration_invitation_not_authorized'
      USING ERRCODE = '42501';
  END IF;

  SELECT c.* INTO collaboration_row
  FROM public.collaborations AS c
  WHERE c.id = _collaboration_id;

  IF NOT FOUND OR _invitee_id IS NULL OR _invitee_id = authenticated_user_id THEN
    RAISE EXCEPTION 'collaboration_invitation_invalid_invitee'
      USING ERRCODE = '22023';
  END IF;

  IF _role IS NULL OR _role NOT IN (
    'creator'::public.collaboration_participant_role,
    'client'::public.collaboration_participant_role,
    'organization'::public.collaboration_participant_role
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_invalid_role'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.collaboration_participants AS cp
    WHERE cp.collaboration_id = _collaboration_id
      AND cp.user_id = _invitee_id
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_user_already_participates'
      USING ERRCODE = '23505';
  END IF;

  IF _role = 'organization'::public.collaboration_participant_role THEN
    IF collaboration_row.organization_id IS NULL
       OR NOT EXISTS (
         SELECT 1
         FROM public.organizations AS o
         WHERE o.id = collaboration_row.organization_id
           AND o.owner_id = _invitee_id
       ) THEN
      RAISE EXCEPTION 'collaboration_invitation_organization_owner_required'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = _invitee_id
      AND ur.role = _role::text::public.app_role
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_role_mismatch'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.collaboration_invitations AS ci
    WHERE ci.collaboration_id = _collaboration_id
      AND ci.invitee_id = _invitee_id
      AND ci.status = 'pending'
  ) THEN
    RAISE EXCEPTION 'collaboration_invitation_duplicate_pending'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.collaboration_invitations (
    collaboration_id,
    inviter_id,
    invitee_id,
    role
  )
  VALUES (
    _collaboration_id,
    authenticated_user_id,
    _invitee_id,
    _role
  )
  RETURNING * INTO invitation_row;

  RETURN invitation_row;
END;
$function$;

CREATE FUNCTION public.respond_to_collaboration_invitation(
  _invitation_id uuid,
  _response text
)
RETURNS public.collaboration_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  invitation_row public.collaboration_invitations;
  collaboration_organization_id uuid;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'collaboration_invitation_authentication_required'
      USING ERRCODE = '28000';
  END IF;

  IF _response IS NULL OR _response NOT IN ('accepted', 'rejected') THEN
    RAISE EXCEPTION 'collaboration_invitation_invalid_response'
      USING ERRCODE = '22023';
  END IF;

  SELECT ci.* INTO invitation_row
  FROM public.collaboration_invitations AS ci
  WHERE ci.id = _invitation_id
    AND ci.invitee_id = authenticated_user_id
    AND ci.status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'collaboration_invitation_not_available'
      USING ERRCODE = '42501';
  END IF;

  IF _response = 'accepted' THEN
    IF EXISTS (
      SELECT 1
      FROM public.collaboration_participants AS cp
      WHERE cp.collaboration_id = invitation_row.collaboration_id
        AND cp.user_id = authenticated_user_id
    ) THEN
      RAISE EXCEPTION 'collaboration_invitation_user_already_participates'
        USING ERRCODE = '23505';
    END IF;

    IF invitation_row.role = 'organization'::public.collaboration_participant_role THEN
      SELECT c.organization_id INTO collaboration_organization_id
      FROM public.collaborations AS c
      WHERE c.id = invitation_row.collaboration_id;

      IF collaboration_organization_id IS NULL
         OR NOT EXISTS (
           SELECT 1
           FROM public.organizations AS o
           WHERE o.id = collaboration_organization_id
             AND o.owner_id = authenticated_user_id
         ) THEN
        RAISE EXCEPTION 'collaboration_invitation_organization_owner_required'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      WHERE ur.user_id = authenticated_user_id
        AND ur.role = invitation_row.role::text::public.app_role
    ) THEN
      RAISE EXCEPTION 'collaboration_invitation_role_mismatch'
        USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.collaboration_participants (
      collaboration_id,
      user_id,
      role
    )
    VALUES (
      invitation_row.collaboration_id,
      authenticated_user_id,
      invitation_row.role
    );
  END IF;

  UPDATE public.collaboration_invitations
  SET status = _response,
      responded_at = pg_catalog.now()
  WHERE id = invitation_row.id
  RETURNING * INTO invitation_row;

  RETURN invitation_row;
END;
$function$;

CREATE FUNCTION public.remove_collaboration_participant(
  _collaboration_id uuid,
  _user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  authenticated_user_id uuid := auth.uid();
  collaboration_owner_id uuid;
BEGIN
  IF authenticated_user_id IS NULL THEN
    RAISE EXCEPTION 'collaboration_participant_authentication_required'
      USING ERRCODE = '28000';
  END IF;

  SELECT c.owner_id INTO collaboration_owner_id
  FROM public.collaborations AS c
  WHERE c.id = _collaboration_id;

  IF NOT FOUND
     OR collaboration_owner_id <> authenticated_user_id
     OR NOT public.is_collaboration_participant(_collaboration_id) THEN
    RAISE EXCEPTION 'collaboration_participant_removal_not_authorized'
      USING ERRCODE = '42501';
  END IF;

  IF _user_id IS NULL OR _user_id = collaboration_owner_id THEN
    RAISE EXCEPTION 'collaboration_owner_access_cannot_be_removed'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.collaboration_participants
  WHERE collaboration_id = _collaboration_id
    AND user_id = _user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'collaboration_participant_not_found'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.collaboration_invitations
  SET status = 'revoked',
      responded_at = pg_catalog.now()
  WHERE collaboration_id = _collaboration_id
    AND status = 'pending'
    AND (invitee_id = _user_id OR inviter_id = _user_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.invite_collaboration_participant(
  uuid,
  uuid,
  public.collaboration_participant_role
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.invite_collaboration_participant(
  uuid,
  uuid,
  public.collaboration_participant_role
) TO authenticated;

REVOKE ALL ON FUNCTION public.respond_to_collaboration_invitation(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_collaboration_invitation(uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.remove_collaboration_participant(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_collaboration_participant(uuid, uuid)
  TO authenticated;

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
AS $function$
  SELECT
    p.username,
    p.display_name,
    NULL::text AS avatar_url,
    p.bio,
    p.location,
    p.website,
    p.created_at
  FROM public.profiles AS p
  WHERE pg_catalog.lower(p.username) = pg_catalog.lower(pg_catalog.btrim(_username))
    AND EXISTS (
      SELECT 1
      FROM public.creator_profiles AS c
      WHERE c.user_id = p.id
        AND c.visibility = 'public'::public.creator_visibility
    )
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.get_public_creator_profile(_username text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.jsonb_build_object(
    'username', p.username,
    'display_name', p.display_name,
    'avatar_path', NULL::text,
    'profile_location', p.location,
    'profile_website', p.website,
    'profile_bio', p.bio,
    'creator', pg_catalog.jsonb_build_object(
      'creator_name', c.creator_name,
      'headline', c.headline,
      'about', c.about,
      'location', c.location,
      'availability', c.availability,
      'experience_level', c.experience_level,
      'years_experience', c.years_experience,
      'website', c.website,
      'links', c.links,
      'created_at', c.created_at,
      'primary_category', (
        SELECT pg_catalog.jsonb_build_object('slug', pc.slug, 'name', pc.name)
        FROM public.creative_categories AS pc
        WHERE pc.id = c.primary_category_id
      ),
      'categories', COALESCE((
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('slug', cc.slug, 'name', cc.name)
          ORDER BY cc.sort_order
        )
        FROM public.creator_profile_categories AS cpc
        JOIN public.creative_categories AS cc ON cc.id = cpc.category_id
        WHERE cpc.creator_profile_id = c.id
      ), '[]'::jsonb),
      'skills', COALESCE((
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('slug', cs.slug, 'name', cs.name)
          ORDER BY cs.name
        )
        FROM public.creator_profile_skills AS cps
        JOIN public.creative_skills AS cs ON cs.id = cps.skill_id
        WHERE cps.creator_profile_id = c.id
      ), '[]'::jsonb)
    )
  )
  FROM public.profiles AS p
  JOIN public.creator_profiles AS c ON c.user_id = p.id
  WHERE pg_catalog.lower(p.username) = pg_catalog.lower(pg_catalog.btrim(_username))
    AND c.visibility = 'public'::public.creator_visibility
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.list_public_creators(_limit integer DEFAULT 24)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(pg_catalog.row_to_json(t)::jsonb ORDER BY t.created_at DESC),
    '[]'::jsonb
  )
  FROM (
    SELECT
      p.username,
      p.display_name,
      NULL::text AS avatar_path,
      c.creator_name,
      c.headline,
      c.location,
      c.availability,
      c.experience_level,
      c.created_at,
      (
        SELECT cc.name
        FROM public.creative_categories AS cc
        WHERE cc.id = c.primary_category_id
      ) AS primary_category
    FROM public.creator_profiles AS c
    JOIN public.profiles AS p ON p.id = c.user_id
    WHERE c.visibility = 'public'::public.creator_visibility
    ORDER BY c.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(_limit, 24), 1), 60)
  ) AS t
$function$;

CREATE OR REPLACE FUNCTION public.get_public_organization(_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'slug', o.slug,
    'logo_path', NULL::text,
    'short_description', o.short_description,
    'description', o.description,
    'organization_type', o.organization_type,
    'location', o.location,
    'website', o.website,
    'links', COALESCE(o.links, '{}'::jsonb),
    'visibility', o.visibility,
    'created_at', o.created_at,
    'updated_at', o.updated_at
  )
  FROM public.organizations AS o
  WHERE pg_catalog.lower(o.slug) = pg_catalog.lower(pg_catalog.btrim(_slug))
    AND o.visibility = 'public'
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.list_public_organizations(_limit integer DEFAULT 24)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(pg_catalog.row_to_json(t)::jsonb ORDER BY t.created_at DESC),
    '[]'::jsonb
  )
  FROM (
    SELECT
      o.id,
      o.slug,
      o.name,
      NULL::text AS logo_path,
      o.short_description,
      o.organization_type,
      o.location,
      o.visibility,
      o.created_at
    FROM public.organizations AS o
    WHERE o.visibility = 'public'
    ORDER BY o.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(_limit, 24), 1), 60)
  ) AS t
$function$;

ALTER FUNCTION public.get_public_profile(text) SET search_path TO '';
ALTER FUNCTION public.get_public_creator_profile(text) SET search_path TO '';
ALTER FUNCTION public.list_public_creators(integer) SET search_path TO '';
ALTER FUNCTION public.get_public_organization(text) SET search_path TO '';
ALTER FUNCTION public.list_public_organizations(integer) SET search_path TO '';
ALTER FUNCTION public.get_public_portfolio(text) SET search_path TO '';
ALTER FUNCTION public.get_public_services(text) SET search_path TO '';
ALTER FUNCTION public.has_role(uuid, public.app_role) SET search_path TO '';
ALTER FUNCTION public.is_username_available(text) SET search_path TO '';
ALTER FUNCTION public.handle_new_user() SET search_path TO '';

REVOKE ALL ON FUNCTION public.get_public_profile(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_profile(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.get_public_creator_profile(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_creator_profile(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.list_public_creators(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_public_creators(integer) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.get_public_organization(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_public_organization(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.list_public_organizations(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_public_organizations(integer) TO anon, authenticated;

COMMIT;
