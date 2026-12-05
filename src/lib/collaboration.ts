export type CollaborationStatus = "draft" | "active" | "completed" | "cancelled";
export type CollaborationParticipantRole = "owner" | "creator" | "client" | "organization";
export type CollaborationInvitationRole = Exclude<CollaborationParticipantRole, "owner">;
export type CollaborationInvitationStatus = "pending" | "accepted" | "rejected" | "revoked";

export type CollaborationInvitation = {
  id: string;
  collaboration_id: string;
  inviter_id: string;
  invitee_id: string;
  role: CollaborationInvitationRole;
  status: CollaborationInvitationStatus;
  created_at: string;
  responded_at: string | null;
};

export type CollaborationParticipant = {
  user_id: string;
  role: CollaborationParticipantRole;
};

export type Collaboration = {
  id: string;
  owner_id: string;
  source_booking_id: string | null;
  organization_id: string | null;
  title: string;
  description: string | null;
  status: CollaborationStatus;
  created_at: string;
  updated_at: string;
  participants: CollaborationParticipant[];
};

export const COLLABORATION_STATUS_LABELS: Record<CollaborationStatus, string> = {
  draft: "Draft",
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const COLLABORATION_ROLE_LABELS: Record<CollaborationParticipantRole, string> = {
  owner: "Owner",
  creator: "Creator",
  client: "Client",
  organization: "Organization",
};

export const COLLABORATION_LIMITS = {
  title: { min: 3, max: 120 },
  description: { max: 2000 },
} as const;

export function validateCollaborationTitle(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return "Add a title for this collaboration.";
  if (value.length < COLLABORATION_LIMITS.title.min)
    return `Title must be at least ${COLLABORATION_LIMITS.title.min} characters.`;
  if (value.length > COLLABORATION_LIMITS.title.max)
    return `Keep the title to ${COLLABORATION_LIMITS.title.max} characters or fewer.`;
  return undefined;
}

export function validateCollaborationInvitationInput(
  inviterId: string,
  inviteeId: string,
  role: unknown,
): string | undefined {
  if (!inviteeId || inviterId === inviteeId) return "collaboration_invitation_invalid_invitee";
  if (role !== "creator" && role !== "client" && role !== "organization")
    return "collaboration_invitation_invalid_role";
  return undefined;
}

export function validateCollaborationInvitationResponse(
  actorId: string,
  invitation: Pick<CollaborationInvitation, "invitee_id" | "status">,
  response: unknown,
): string | undefined {
  if (actorId !== invitation.invitee_id) return "collaboration_invitation_not_available";
  if (invitation.status !== "pending") return "collaboration_invitation_not_available";
  if (response !== "accepted" && response !== "rejected")
    return "collaboration_invitation_invalid_response";
  return undefined;
}

export function collaborationErrorMessage(message: string | undefined): string {
  const raw = (message ?? "").toLowerCase();
  if (raw.includes("collaboration_invitation_invalid_invitee")) {
    return "Choose a different account to invite.";
  }
  if (
    raw.includes("collaboration_invitation_invalid_role") ||
    raw.includes("collaboration_invitation_role_mismatch") ||
    raw.includes("collaboration_invitation_organization_owner_required")
  ) {
    return "This account cannot be invited with the selected role.";
  }
  if (
    raw.includes("collaboration_invitation_duplicate_pending") ||
    raw.includes("collaboration_invitation_user_already_participates")
  ) {
    return "This account already has access or a pending invitation.";
  }
  if (raw.includes("collaboration_invitation_not_available")) {
    return "This invitation is no longer available.";
  }
  if (
    raw.includes("collaboration_invitation_not_authorized") ||
    raw.includes("collaboration_participant_removal_not_authorized")
  ) {
    return "You do not have permission to perform that collaboration action.";
  }
  if (raw.includes("collaboration_invitation_authentication_required")) {
    return "Your session expired. Please log in again.";
  }
  if (raw.includes("collaboration_requires_accepted_booking")) {
    return "A collaboration can only start from an accepted booking.";
  }
  if (raw.includes("invalid_collaboration_status_transition")) {
    return "This collaboration status cannot be changed that way.";
  }
  if (raw.includes("row-level security") || raw.includes("permission") || raw.includes("policy")) {
    return "You do not have permission to perform that collaboration action.";
  }
  if (raw.includes("jwt") || raw.includes("session")) {
    return "Your session expired. Please log in again.";
  }
  if (raw.includes("failed to fetch") || raw.includes("network")) {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  return "We couldn't save this collaboration. Please try again.";
}
