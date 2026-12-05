BEGIN;

DROP POLICY IF EXISTS "Users can create their own collaborations"
  ON public.collaborations;

CREATE POLICY "Users can create their own collaborations"
  ON public.collaborations FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = owner_id
    AND (
      organization_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.organizations o
        WHERE o.id = collaborations.organization_id
          AND o.owner_id = auth.uid()
      )
    )
    AND source_booking_id IS NULL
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
AS $$
DECLARE
  booking_row public.bookings;
  collaboration_row public.collaborations;
  owner_role public.collaboration_participant_role;
  other_user_id uuid;
  other_role public.collaboration_participant_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT b.* INTO booking_row
  FROM public.bookings AS b
  WHERE b.id = _booking_id
    AND b.status = 'accepted'::public.booking_status
    AND (b.requester_id = auth.uid() OR b.creator_id = auth.uid());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'collaboration_requires_accepted_booking' USING ERRCODE = 'check_violation';
  END IF;

  owner_role := 'owner'::public.collaboration_participant_role;
  IF auth.uid() = booking_row.requester_id THEN
    other_user_id := booking_row.creator_id;
    other_role := 'creator'::public.collaboration_participant_role;
  ELSE
    other_user_id := booking_row.requester_id;
    other_role := 'client'::public.collaboration_participant_role;
  END IF;

  INSERT INTO public.collaborations (owner_id, source_booking_id, title, description, status)
  VALUES (auth.uid(), booking_row.id, btrim(_title), NULLIF(btrim(_description), ''), 'active')
  RETURNING * INTO collaboration_row;

  INSERT INTO public.collaboration_participants (collaboration_id, user_id, role)
  VALUES
    (collaboration_row.id, auth.uid(), owner_role),
    (collaboration_row.id, other_user_id, other_role);

  RETURN collaboration_row;
END;
$$;

REVOKE ALL ON FUNCTION public.create_collaboration_from_booking(uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_collaboration_from_booking(uuid, text, text)
  TO authenticated;

COMMIT;
