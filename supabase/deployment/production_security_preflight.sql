-- READ-ONLY production preflight. Run only with an authorized database metadata
-- read session. This file contains SELECT statements only; it does not call
-- application RPCs or create/change database objects, policies, grants, or data.

-- Review the complete migration ledger first.
SELECT version::text AS applied_version, name AS migration_name
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- Required foundation and launch migration versions.
WITH required_migrations(version, migration_name) AS (
  VALUES
    ('20260811190100', 'portfolio foundation'),
    ('20260914000000', 'organization foundation'),
    ('20260916000000', 'booking foundation'),
    ('20260916020000', 'collaboration foundation'),
    ('20260916050000', 'media foundation'),
    ('20261118140000', 'restrict avatar object reads'),
    ('20261128091115', 'save creator profile transaction'),
    ('20261128093010', 'booking cancelled status'),
    ('20261128093011', 'cancel booking RPC'),
    ('20261128094000', 'validate collaboration booking insert'),
    ('20261129145500', 'booking availability and organization ownership'),
    ('20261201103200', 'public profile visibility'),
    ('20261201105000', 'organization logo bucket settings'),
    ('20261201134800', 'collaboration invitation authorization'),
    ('20261201140000', 'avatar and portfolio bucket settings')
)
SELECT
  'Migration: ' || required_migrations.migration_name AS requirement,
  CASE WHEN applied.version IS NULL THEN 'FAIL' ELSE 'PASS' END AS result,
  COALESCE(applied.version::text, 'version is absent from migration ledger') AS detail
FROM required_migrations
LEFT JOIN supabase_migrations.schema_migrations AS applied
  ON applied.version::text = required_migrations.version
ORDER BY required_migrations.version;

-- Required tables and columns.
WITH required_columns(table_name, column_name) AS (
  VALUES
    ('profiles', 'id'),
    ('profiles', 'username'),
    ('creator_profiles', 'id'),
    ('creator_profiles', 'user_id'),
    ('creator_profiles', 'visibility'),
    ('portfolio_items', 'id'),
    ('portfolio_items', 'user_id'),
    ('portfolio_items', 'creator_profile_id'),
    ('portfolio_items', 'visibility'),
    ('portfolio_items', 'media_path'),
    ('portfolio_items', 'thumbnail_path'),
    ('services', 'id'),
    ('services', 'user_id'),
    ('services', 'creator_profile_id'),
    ('services', 'visibility'),
    ('bookings', 'id'),
    ('bookings', 'requester_id'),
    ('bookings', 'creator_id'),
    ('bookings', 'service_id'),
    ('bookings', 'status'),
    ('organizations', 'id'),
    ('organizations', 'owner_id'),
    ('collaborations', 'id'),
    ('collaborations', 'owner_id'),
    ('collaborations', 'source_booking_id'),
    ('collaborations', 'organization_id'),
    ('collaboration_participants', 'collaboration_id'),
    ('collaboration_participants', 'user_id'),
    ('collaboration_participants', 'role'),
    ('collaboration_invitations', 'id'),
    ('collaboration_invitations', 'collaboration_id'),
    ('collaboration_invitations', 'inviter_id'),
    ('collaboration_invitations', 'invitee_id'),
    ('collaboration_invitations', 'role'),
    ('collaboration_invitations', 'status'),
    ('collaboration_invitations', 'responded_at')
)
SELECT
  format('Column: public.%I.%I', required_columns.table_name, required_columns.column_name)
    AS requirement,
  CASE WHEN column_info.column_name IS NULL THEN 'FAIL' ELSE 'PASS' END AS result,
  CASE WHEN column_info.column_name IS NULL THEN 'missing' ELSE 'present' END AS detail
FROM required_columns
LEFT JOIN information_schema.columns AS column_info
  ON column_info.table_schema = 'public'
  AND column_info.table_name = required_columns.table_name
  AND column_info.column_name = required_columns.column_name
ORDER BY required_columns.table_name, required_columns.column_name;

-- Required RPC signatures and grants.
WITH required_functions(signature, function_name, anon_required, authenticated_required) AS (
  VALUES
    ('public.save_creator_profile(text,text,text,uuid,text,public.creator_availability,public.creator_experience,smallint,text,jsonb,public.creator_visibility,uuid[],uuid[])', 'save_creator_profile', false, true),
    ('public.cancel_booking(uuid)', 'cancel_booking', false, true),
    ('public.create_booking(uuid,text)', 'create_booking', false, true),
    ('public.create_collaboration_from_booking(uuid,text,text)', 'create_collaboration_from_booking', false, true),
    ('public.invite_collaboration_participant(uuid,uuid,public.collaboration_participant_role)', 'invite_collaboration_participant', false, true),
    ('public.respond_to_collaboration_invitation(uuid,text)', 'respond_to_collaboration_invitation', false, true),
    ('public.remove_collaboration_participant(uuid,uuid)', 'remove_collaboration_participant', false, true),
    ('public.is_collaboration_participant(uuid)', 'is_collaboration_participant', false, true),
    ('public.enforce_collaboration_organization_owner()', 'enforce_collaboration_organization_owner', false, false),
    ('public.get_public_profile(text)', 'get_public_profile', true, true),
    ('public.get_public_creator_profile(text)', 'get_public_creator_profile', true, true),
    ('public.list_public_creators(integer)', 'list_public_creators', true, true),
    ('public.get_public_portfolio(text)', 'get_public_portfolio', true, true),
    ('public.get_public_services(text)', 'get_public_services', true, true),
    ('public.get_public_organization(text)', 'get_public_organization', true, true),
    ('public.list_public_organizations(integer)', 'list_public_organizations', true, true)
),
resolved AS (
  SELECT
    required_functions.*,
    pg_catalog.to_regprocedure(required_functions.signature) AS function_oid
  FROM required_functions
)
SELECT
  'RPC: ' || function_name AS requirement,
  CASE
    WHEN function_oid IS NULL THEN 'FAIL'
    WHEN anon_required
      AND NOT COALESCE(pg_catalog.has_function_privilege('anon', function_oid, 'EXECUTE'), false)
      THEN 'FAIL'
    WHEN authenticated_required
      AND NOT COALESCE(pg_catalog.has_function_privilege('authenticated', function_oid, 'EXECUTE'), false)
      THEN 'FAIL'
    ELSE 'PASS'
  END AS result,
  CASE
    WHEN function_oid IS NULL THEN 'required signature is missing'
    ELSE 'signature present; required execution grants checked'
  END AS detail
FROM resolved
ORDER BY function_name;

-- Public profile and portfolio RPCs must enforce public creator/item visibility.
WITH visibility_functions(signature, function_name, required_terms) AS (
  VALUES
    ('public.get_public_profile(text)', 'get_public_profile', ARRAY['c.visibility', 'public']),
    ('public.get_public_creator_profile(text)', 'get_public_creator_profile', ARRAY['c.visibility', 'public']),
    ('public.list_public_creators(integer)', 'list_public_creators', ARRAY['c.visibility', 'public']),
    ('public.get_public_portfolio(text)', 'get_public_portfolio', ARRAY['c.visibility', 'i.visibility', 'public']),
    ('public.get_public_services(text)', 'get_public_services', ARRAY['c.visibility', 's.visibility', 'public']),
    ('public.get_public_organization(text)', 'get_public_organization', ARRAY['o.visibility', 'public']),
    ('public.list_public_organizations(integer)', 'list_public_organizations', ARRAY['o.visibility', 'public'])
)
SELECT
  'Public visibility filter: ' || visibility_functions.function_name AS requirement,
  CASE
    WHEN proc.oid IS NULL THEN 'FAIL'
    WHEN proc.prosecdef AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(visibility_functions.required_terms) AS required_term(term)
      WHERE pg_catalog.pg_get_functiondef(proc.oid)
        NOT ILIKE '%' || required_term.term || '%'
    )
      THEN 'PASS'
    ELSE 'FAIL'
  END AS result,
  CASE
    WHEN proc.oid IS NULL THEN 'required function is missing'
    ELSE 'security-definer status and expected visibility predicate fragments checked'
  END AS detail
FROM visibility_functions
LEFT JOIN pg_catalog.pg_proc AS proc
  ON proc.oid = pg_catalog.to_regprocedure(visibility_functions.signature)::oid
ORDER BY visibility_functions.function_name;

-- Booking cancellation enum and function.
SELECT
  'booking_status.cancelled enum value' AS requirement,
  CASE WHEN EXISTS (
    SELECT 1
    FROM pg_catalog.pg_enum AS enum_value
    JOIN pg_catalog.pg_type AS enum_type ON enum_type.oid = enum_value.enumtypid
    JOIN pg_catalog.pg_namespace AS enum_schema ON enum_schema.oid = enum_type.typnamespace
    WHERE enum_schema.nspname = 'public'
      AND enum_type.typname = 'booking_status'
      AND enum_value.enumlabel = 'cancelled'
  ) THEN 'PASS' ELSE 'FAIL' END AS result,
  'enum label must exist before cancel_booking is used' AS detail
UNION ALL
SELECT
  'booking_status.cancelled ordering',
  CASE WHEN (
    SELECT cancelled.enum_sort_order > rejected.enum_sort_order
    FROM (
      SELECT enum_value.enumsortorder AS enum_sort_order
      FROM pg_catalog.pg_enum AS enum_value
      JOIN pg_catalog.pg_type AS enum_type ON enum_type.oid = enum_value.enumtypid
      JOIN pg_catalog.pg_namespace AS enum_schema ON enum_schema.oid = enum_type.typnamespace
      WHERE enum_schema.nspname = 'public'
        AND enum_type.typname = 'booking_status'
        AND enum_value.enumlabel = 'cancelled'
    ) AS cancelled
    CROSS JOIN (
      SELECT enum_value.enumsortorder AS enum_sort_order
      FROM pg_catalog.pg_enum AS enum_value
      JOIN pg_catalog.pg_type AS enum_type ON enum_type.oid = enum_value.enumtypid
      JOIN pg_catalog.pg_namespace AS enum_schema ON enum_schema.oid = enum_type.typnamespace
      WHERE enum_schema.nspname = 'public'
        AND enum_type.typname = 'booking_status'
        AND enum_value.enumlabel = 'rejected'
    ) AS rejected
  ) IS TRUE THEN 'PASS' ELSE 'FAIL' END,
  'cancelled must be ordered after rejected'
UNION ALL
SELECT
  'cancel_booking RPC signature and grant',
  CASE WHEN pg_catalog.to_regprocedure('public.cancel_booking(uuid)') IS NOT NULL
    AND pg_catalog.has_function_privilege(
      'authenticated',
      pg_catalog.to_regprocedure('public.cancel_booking(uuid)'),
      'EXECUTE'
    )
    THEN 'PASS' ELSE 'FAIL' END,
  'public.cancel_booking(uuid), executable by authenticated only';

WITH booking_guard AS (
  SELECT
    pg_catalog.to_regprocedure('public.enforce_booking_status_transition()') AS function_oid,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_trigger AS trigger_row
      JOIN pg_catalog.pg_class AS relation ON relation.oid = trigger_row.tgrelid
      JOIN pg_catalog.pg_namespace AS relation_schema ON relation_schema.oid = relation.relnamespace
      WHERE relation_schema.nspname = 'public'
        AND relation.relname = 'bookings'
        AND trigger_row.tgname = 'bookings_enforce_status_transition'
        AND NOT trigger_row.tgisinternal
        AND trigger_row.tgenabled <> 'D'
    ) AS trigger_exists
)
SELECT
  'Booking cancellation transition guard' AS requirement,
  CASE
    WHEN function_oid IS NULL OR NOT trigger_exists THEN 'FAIL'
    WHEN pg_catalog.pg_get_functiondef(function_oid) ILIKE '%auth.uid%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%cancelled%'
      THEN 'PASS'
    ELSE 'FAIL'
  END AS result,
  'enabled status trigger must permit cancellation only through the requester rule' AS detail
FROM booking_guard
UNION ALL
SELECT
  'Requester-only pending-booking cancellation policy',
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'bookings'
      AND policy.policyname = 'Requesters can cancel their own pending bookings'
      AND policy.cmd = 'UPDATE'
      AND policy.qual ILIKE '%requester_id%'
      AND policy.qual ILIKE '%pending%'
      AND policy.with_check ILIKE '%cancelled%'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'policy must constrain requester, pending state, and cancelled result';

-- Booking availability and accepted-booking collaboration checks.
WITH create_booking_function AS (
  SELECT pg_catalog.to_regprocedure('public.create_booking(uuid,text)') AS function_oid
)
SELECT
  'Public booking availability validation' AS requirement,
  CASE
    WHEN function_oid IS NULL THEN 'FAIL'
    WHEN pg_catalog.pg_get_functiondef(function_oid) ILIKE '%visibility%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%available%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%limited%'
      THEN 'PASS'
    ELSE 'FAIL'
  END AS result,
  'function body must constrain public visibility and available/limited status' AS detail
FROM create_booking_function
UNION ALL
SELECT
  'Accepted-booking collaboration validation',
  CASE
    WHEN function_oid IS NULL THEN 'FAIL'
    WHEN pg_catalog.pg_get_functiondef(function_oid) ILIKE '%accepted%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%requester_id%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%creator_id%'
      THEN 'PASS'
    ELSE 'FAIL'
  END,
  'function body must require an accepted booking involving auth.uid()'
FROM (
  SELECT pg_catalog.to_regprocedure(
    'public.create_collaboration_from_booking(uuid,text,text)'
  ) AS function_oid
) AS collaboration_function;

-- Organization ownership trigger installed by the prerequisite migration.
WITH organization_guard AS (
  SELECT
    pg_catalog.to_regprocedure('public.enforce_collaboration_organization_owner()') AS function_oid,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_trigger AS trigger_row
      JOIN pg_catalog.pg_class AS relation ON relation.oid = trigger_row.tgrelid
      JOIN pg_catalog.pg_namespace AS relation_schema ON relation_schema.oid = relation.relnamespace
      WHERE relation_schema.nspname = 'public'
        AND relation.relname = 'collaborations'
        AND trigger_row.tgname = 'collaborations_validate_organization_owner'
        AND NOT trigger_row.tgisinternal
        AND trigger_row.tgenabled <> 'D'
    ) AS trigger_exists
)
SELECT
  'Collaboration organization-owner trigger' AS requirement,
  CASE
    WHEN function_oid IS NULL OR NOT trigger_exists THEN 'FAIL'
    WHEN pg_catalog.pg_get_functiondef(function_oid) ILIKE '%auth.uid%'
      AND pg_catalog.pg_get_functiondef(function_oid) ILIKE '%owner_id%'
      THEN 'PASS'
    ELSE 'FAIL'
  END AS result,
  'enabled trigger and trigger function must both exist' AS detail
FROM organization_guard;

-- Invitation constraints and RLS.
WITH required_constraints(constraint_name) AS (
  VALUES
    ('collaboration_invitations_distinct_users'),
    ('collaboration_invitations_non_privileged_role'),
    ('collaboration_invitations_valid_status'),
    ('collaboration_invitations_response_timestamp')
)
SELECT
  'Invitation constraint: ' || required_constraints.constraint_name AS requirement,
  CASE WHEN EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS constraint_row
    JOIN pg_catalog.pg_class AS relation ON relation.oid = constraint_row.conrelid
    JOIN pg_catalog.pg_namespace AS relation_schema ON relation_schema.oid = relation.relnamespace
    WHERE relation_schema.nspname = 'public'
      AND relation.relname = 'collaboration_invitations'
      AND constraint_row.conname = required_constraints.constraint_name
  ) THEN 'PASS' ELSE 'FAIL' END AS result,
  'constraint metadata only' AS detail
FROM required_constraints
UNION ALL
SELECT
  'collaboration_invitations RLS enabled',
  CASE WHEN COALESCE((
    SELECT relation.relrowsecurity
    FROM pg_catalog.pg_class AS relation
    WHERE relation.oid = pg_catalog.to_regclass('public.collaboration_invitations')
  ), false) THEN 'PASS' ELSE 'FAIL' END,
  'RLS must be enabled';

WITH invitation_rpc_requirements(signature, function_name, required_terms) AS (
  VALUES
    ('public.invite_collaboration_participant(uuid,uuid,public.collaboration_participant_role)', 'invite_collaboration_participant', ARRAY['is_collaboration_participant', 'invitee_id', 'pending']),
    ('public.respond_to_collaboration_invitation(uuid,text)', 'respond_to_collaboration_invitation', ARRAY['invitee_id', 'pending', 'accepted', 'rejected']),
    ('public.remove_collaboration_participant(uuid,uuid)', 'remove_collaboration_participant', ARRAY['owner_id', 'is_collaboration_participant'])
)
SELECT
  'Invitation authorization RPC: ' || invitation_rpc_requirements.function_name AS requirement,
  CASE
    WHEN proc.oid IS NULL THEN 'FAIL'
    WHEN NOT pg_catalog.has_function_privilege(
      'authenticated',
      proc.oid,
      'EXECUTE'
    ) THEN 'FAIL'
    WHEN EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(invitation_rpc_requirements.required_terms) AS required_term(term)
      WHERE pg_catalog.pg_get_functiondef(proc.oid)
        NOT ILIKE '%' || required_term.term || '%'
    ) THEN 'FAIL'
    ELSE 'PASS'
  END AS result,
  'signature, authenticated grant, and authorization predicate fragments checked' AS detail
FROM invitation_rpc_requirements
LEFT JOIN pg_catalog.pg_proc AS proc
  ON proc.oid = pg_catalog.to_regprocedure(invitation_rpc_requirements.signature)::oid
UNION ALL
SELECT
  'Unique pending collaboration invitation index',
  CASE WHEN EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index AS index_row
    JOIN pg_catalog.pg_class AS index_relation ON index_relation.oid = index_row.indexrelid
    JOIN pg_catalog.pg_namespace AS index_schema ON index_schema.oid = index_relation.relnamespace
    JOIN pg_catalog.pg_class AS table_relation ON table_relation.oid = index_row.indrelid
    JOIN pg_catalog.pg_namespace AS table_schema ON table_schema.oid = table_relation.relnamespace
    WHERE index_schema.nspname = 'public'
      AND index_relation.relname = 'collaboration_invitations_one_pending_per_user'
      AND table_schema.nspname = 'public'
      AND table_relation.relname = 'collaboration_invitations'
      AND index_row.indisunique
      AND pg_catalog.pg_get_indexdef(index_row.indexrelid) ILIKE '%collaboration_id%'
      AND pg_catalog.pg_get_indexdef(index_row.indexrelid) ILIKE '%invitee_id%'
      AND pg_catalog.pg_get_expr(index_row.indpred, index_row.indrelid) ILIKE '%pending%'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'one pending invite per collaboration and invitee';

-- Invitation and collaboration participant authorization policies.
SELECT
  'Invitation related-user read policy',
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'collaboration_invitations'
      AND policy.policyname = 'collaboration_invitations_related_users_read'
      AND policy.cmd = 'SELECT'
      AND policy.qual ILIKE '%invitee_id%'
      AND policy.qual ILIKE '%is_collaboration_participant%'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'must restrict reads to invitees and collaboration participants'
UNION ALL
SELECT
  'Invitation table SELECT grant',
  CASE WHEN pg_catalog.has_table_privilege(
    'authenticated',
    'public.collaboration_invitations',
    'SELECT'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'authenticated callers need SELECT to read their own invitations through RLS'
UNION ALL
SELECT
  'Collaboration participant membership guard',
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'collaborations'
      AND policy.policyname = 'collaboration_membership_select_guard'
      AND policy.cmd = 'SELECT'
      AND policy.permissive = 'RESTRICTIVE'
      AND policy.qual ILIKE '%is_collaboration_participant%'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'restrictive SELECT policy must require active participation'
UNION ALL
SELECT
  'Collaboration participant-table membership guard',
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'collaboration_participants'
      AND policy.policyname = 'collaboration_participants_membership_guard'
      AND policy.cmd = 'SELECT'
      AND policy.permissive = 'RESTRICTIVE'
      AND policy.qual ILIKE '%is_collaboration_participant%'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'restrictive SELECT policy must require active participation'
UNION ALL
SELECT
  'Collaboration participant-table SELECT grant',
  CASE WHEN pg_catalog.has_table_privilege(
    'authenticated',
    'public.collaboration_participants',
    'SELECT'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'participants can be listed only through the restrictive RLS policy'
UNION ALL
SELECT
  'Direct collaboration participant writes revoked',
  CASE WHEN NOT pg_catalog.has_table_privilege(
    'authenticated',
    'public.collaboration_participants',
    'INSERT'
  )
    AND NOT pg_catalog.has_table_privilege(
      'authenticated',
      'public.collaboration_participants',
      'UPDATE'
    )
    AND NOT pg_catalog.has_table_privilege(
      'authenticated',
      'public.collaboration_participants',
      'DELETE'
  ) THEN 'PASS' ELSE 'FAIL' END,
  'membership changes must use authorized invitation RPCs';

-- Private bucket settings.
WITH bucket_requirements(bucket_id, expected_size, expected_mime_types) AS (
  VALUES
    ('avatars', 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]),
    ('portfolio', 104857600, ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/avif',
      'video/mp4', 'video/webm', 'video/quicktime',
      'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav',
      'audio/mp4', 'audio/aac', 'audio/ogg'
    ]::text[]),
    ('organization_logos', 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[])
)
SELECT
  'Private storage bucket: ' || bucket_requirements.bucket_id AS requirement,
  CASE
    WHEN bucket.id IS NULL THEN 'FAIL'
    WHEN bucket.public IS NOT FALSE
      OR bucket.file_size_limit IS DISTINCT FROM bucket_requirements.expected_size
      OR bucket.allowed_mime_types IS NULL
      OR NOT (bucket.allowed_mime_types @> bucket_requirements.expected_mime_types)
      OR cardinality(bucket.allowed_mime_types) <> cardinality(bucket_requirements.expected_mime_types)
      THEN 'FAIL'
    ELSE 'PASS'
  END AS result,
  'private flag, byte limit, and exact MIME allowlist checked' AS detail
FROM bucket_requirements
LEFT JOIN storage.buckets AS bucket ON bucket.id = bucket_requirements.bucket_id
ORDER BY bucket_requirements.bucket_id;

-- Required owner-only storage read policies and all potentially relevant
-- permissive storage.objects policies. Any unexpected policy requires review.
WITH expected_reads(bucket_id, policy_name) AS (
  VALUES
    ('avatars', 'Users can read their own avatars'),
    ('portfolio', 'Creators read their own portfolio media'),
    ('organization_logos', 'Users can read organization logos in their own folder')
),
storage_policies AS (
  SELECT policyname, roles, cmd, permissive, qual, with_check
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND permissive = 'PERMISSIVE'
)
SELECT
  'Owner-only storage read policy: ' || expected_reads.bucket_id AS requirement,
  CASE WHEN EXISTS (
    SELECT 1
    FROM storage_policies AS policy
    WHERE policy.policyname = expected_reads.policy_name
      AND policy.cmd = 'SELECT'
      AND 'authenticated' = ANY(policy.roles)
      AND policy.qual ILIKE '%' || expected_reads.bucket_id || '%'
      AND policy.qual ILIKE '%auth.uid%'
      AND policy.qual ILIKE '%foldername%'
  ) THEN 'PASS' ELSE 'FAIL' END AS result,
  expected_reads.policy_name AS detail
FROM expected_reads
UNION ALL
SELECT
  'Permissive storage.objects policy: ' || policy.policyname,
  CASE
    WHEN policy.cmd = 'SELECT'
      AND (
        'anon' = ANY(policy.roles)
        OR 'public' = ANY(policy.roles)
        OR policy.qual IS NULL
        OR policy.qual NOT ILIKE '%bucket_id%'
        OR (
          (
            policy.qual ILIKE '%avatars%'
            OR policy.qual ILIKE '%portfolio%'
            OR policy.qual ILIKE '%organization_logos%'
          )
          AND (
            policy.qual NOT ILIKE '%auth.uid%'
            OR policy.qual NOT ILIKE '%foldername%'
          )
        )
      )
      THEN 'FAIL'
    WHEN policy.cmd = 'SELECT'
      AND policy.qual ILIKE '%bucket_id%'
      AND policy.qual ILIKE '%auth.uid%'
      AND policy.qual ILIKE '%foldername%'
      THEN 'PASS'
    WHEN policy.cmd = 'INSERT'
      AND (
        'anon' = ANY(policy.roles)
        OR 'public' = ANY(policy.roles)
        OR policy.with_check IS NULL
        OR policy.with_check NOT ILIKE '%bucket_id%'
        OR policy.with_check NOT ILIKE '%auth.uid%'
        OR policy.with_check NOT ILIKE '%foldername%'
      )
      THEN 'FAIL'
    WHEN policy.cmd = 'INSERT'
      AND policy.with_check ILIKE '%bucket_id%'
      AND policy.with_check ILIKE '%auth.uid%'
      AND policy.with_check ILIKE '%foldername%'
      THEN 'PASS'
    WHEN policy.cmd = 'DELETE'
      AND (
        'anon' = ANY(policy.roles)
        OR 'public' = ANY(policy.roles)
        OR policy.qual IS NULL
        OR policy.qual NOT ILIKE '%bucket_id%'
        OR policy.qual NOT ILIKE '%auth.uid%'
        OR policy.qual NOT ILIKE '%foldername%'
      )
      THEN 'FAIL'
    WHEN policy.cmd = 'DELETE'
      AND policy.qual ILIKE '%bucket_id%'
      AND policy.qual ILIKE '%auth.uid%'
      AND policy.qual ILIKE '%foldername%'
      THEN 'PASS'
    WHEN policy.cmd = 'UPDATE'
      AND (
        'anon' = ANY(policy.roles)
        OR 'public' = ANY(policy.roles)
        OR policy.qual IS NULL
        OR policy.with_check IS NULL
        OR policy.qual NOT ILIKE '%bucket_id%'
        OR policy.qual NOT ILIKE '%auth.uid%'
        OR policy.qual NOT ILIKE '%foldername%'
        OR policy.with_check NOT ILIKE '%bucket_id%'
        OR policy.with_check NOT ILIKE '%auth.uid%'
        OR policy.with_check NOT ILIKE '%foldername%'
      )
      THEN 'FAIL'
    WHEN policy.cmd = 'UPDATE'
      AND policy.qual ILIKE '%bucket_id%'
      AND policy.qual ILIKE '%auth.uid%'
      AND policy.qual ILIKE '%foldername%'
      AND policy.with_check ILIKE '%bucket_id%'
      AND policy.with_check ILIKE '%auth.uid%'
      AND policy.with_check ILIKE '%foldername%'
      THEN 'PASS'
    WHEN policy.cmd = 'ALL'
      AND (
        'anon' = ANY(policy.roles)
        OR 'public' = ANY(policy.roles)
        OR policy.qual IS NULL
        OR policy.with_check IS NULL
        OR policy.qual NOT ILIKE '%bucket_id%'
        OR policy.qual NOT ILIKE '%auth.uid%'
        OR policy.qual NOT ILIKE '%foldername%'
        OR policy.with_check NOT ILIKE '%bucket_id%'
        OR policy.with_check NOT ILIKE '%auth.uid%'
        OR policy.with_check NOT ILIKE '%foldername%'
      )
      THEN 'FAIL'
    WHEN policy.cmd = 'ALL'
      AND policy.qual ILIKE '%bucket_id%'
      AND policy.qual ILIKE '%auth.uid%'
      AND policy.qual ILIKE '%foldername%'
      AND policy.with_check ILIKE '%bucket_id%'
      AND policy.with_check ILIKE '%auth.uid%'
      AND policy.with_check ILIKE '%foldername%'
      THEN 'PASS'
    ELSE 'REVIEW'
  END AS result,
  format(
    'cmd=%s roles=%s using=%s check=%s',
    policy.cmd,
    policy.roles,
    COALESCE(policy.qual, '<none>'),
    COALESCE(policy.with_check, '<none>')
  ) AS detail
FROM storage_policies AS policy
ORDER BY requirement;
