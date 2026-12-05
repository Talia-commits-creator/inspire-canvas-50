import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  validateCollaborationInvitationInput,
  validateCollaborationInvitationResponse,
  type Collaboration,
  type CollaborationInvitation,
  type CollaborationInvitationRole,
} from "@/lib/collaboration";

const COLLABORATION_COLUMNS =
  "id, owner_id, source_booking_id, organization_id, title, description, status, created_at, updated_at, participants:collaboration_participants(user_id, role)";

type CollaborationResult = { data: unknown; error: { message?: string } | null };
type CollaborationQuery = PromiseLike<CollaborationResult> & {
  select: (columns: string) => CollaborationQuery;
  eq: (column: string, value: string) => CollaborationQuery;
  order: (column: string, options: { ascending: boolean }) => CollaborationQuery;
};
type CollaborationRpcArgs = {
  create_collaboration_from_booking: {
    _booking_id: string;
    _title: string;
    _description: string | null;
  };
  invite_collaboration_participant: {
    _collaboration_id: string;
    _invitee_id: string;
    _role: CollaborationInvitationRole;
  };
  respond_to_collaboration_invitation: {
    _invitation_id: string;
    _response: "accepted" | "rejected";
  };
  remove_collaboration_participant: {
    _collaboration_id: string;
    _user_id: string;
  };
};
type CollaborationClient = {
  from: (table: "collaborations" | "collaboration_invitations") => CollaborationQuery;
  rpc<Name extends keyof CollaborationRpcArgs>(
    name: Name,
    args: CollaborationRpcArgs[Name],
  ): PromiseLike<CollaborationResult>;
};

function collaborationClient() {
  return supabase as unknown as CollaborationClient;
}

export function collaborationsKey(userId: string | undefined) {
  return ["collaborations", userId ?? "anonymous"] as const;
}

export function useMyCollaborations() {
  const { user, loading } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: collaborationsKey(userId),
    enabled: Boolean(userId) && !loading,
    staleTime: 15_000,
    queryFn: async (): Promise<Collaboration[]> => {
      const { data, error } = await collaborationClient()
        .from("collaborations")
        .select(COLLABORATION_COLUMNS)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Collaboration[];
    },
  });
}

export function useCreateCollaborationFromBooking() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      bookingId,
      title,
      description,
    }: {
      bookingId: string;
      title: string;
      description?: string | null;
    }) => {
      if (!user) throw new Error("session expired");
      const { data, error } = await collaborationClient().rpc("create_collaboration_from_booking", {
        _booking_id: bookingId,
        _title: title,
        _description: description ?? null,
      });
      if (error) throw error;
      return data as Collaboration;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: collaborationsKey(user?.id) });
    },
  });
}

export function collaborationInvitationsKey(userId: string | undefined) {
  return ["collaboration-invitations", userId ?? "anonymous"] as const;
}

export function useMyCollaborationInvitations() {
  const { user, loading } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: collaborationInvitationsKey(userId),
    enabled: Boolean(userId) && !loading,
    staleTime: 15_000,
    queryFn: async (): Promise<CollaborationInvitation[]> => {
      const { data, error } = await collaborationClient()
        .from("collaboration_invitations")
        .select(
          "id, collaboration_id, inviter_id, invitee_id, role, status, created_at, responded_at",
        )
        .eq("invitee_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CollaborationInvitation[];
    },
  });
}

export function useInviteCollaborationParticipant() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      collaborationId,
      inviteeId,
      role,
    }: {
      collaborationId: string;
      inviteeId: string;
      role: CollaborationInvitationRole;
    }) => {
      if (!user) throw new Error("session expired");
      const validationError = validateCollaborationInvitationInput(user.id, inviteeId, role);
      if (validationError) throw new Error(validationError);

      const { data, error } = await collaborationClient().rpc("invite_collaboration_participant", {
        _collaboration_id: collaborationId,
        _invitee_id: inviteeId,
        _role: role,
      });
      if (error) throw error;
      return data as CollaborationInvitation;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: collaborationInvitationsKey(user?.id),
      });
    },
  });
}

export function useRespondToCollaborationInvitation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invitation,
      response,
    }: {
      invitation: Pick<CollaborationInvitation, "id" | "invitee_id" | "status">;
      response: "accepted" | "rejected";
    }) => {
      if (!user) throw new Error("session expired");
      const validationError = validateCollaborationInvitationResponse(
        user.id,
        invitation,
        response,
      );
      if (validationError) throw new Error(validationError);

      const { data, error } = await collaborationClient().rpc(
        "respond_to_collaboration_invitation",
        { _invitation_id: invitation.id, _response: response },
      );
      if (error) throw error;
      return data as CollaborationInvitation;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: collaborationInvitationsKey(user?.id),
      });
      void queryClient.invalidateQueries({ queryKey: collaborationsKey(user?.id) });
    },
  });
}

export function useRemoveCollaborationParticipant() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      collaborationId,
      userId,
    }: {
      collaborationId: string;
      userId: string;
    }) => {
      if (!user) throw new Error("session expired");
      const { error } = await collaborationClient().rpc("remove_collaboration_participant", {
        _collaboration_id: collaborationId,
        _user_id: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: collaborationsKey(user?.id) });
      void queryClient.invalidateQueries({
        queryKey: collaborationInvitationsKey(user?.id),
      });
    },
  });
}
