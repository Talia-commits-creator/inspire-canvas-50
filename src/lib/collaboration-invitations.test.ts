import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  collaborationErrorMessage,
  validateCollaborationInvitationInput,
  validateCollaborationInvitationResponse,
} from "./collaboration.ts";

const INVITER = "bcebb5ad-70ce-4ad3-a068-83210bcbeaa3";
const INVITEE = "cbc55b82-b078-4135-a00f-f93d60511cf7";

describe("collaboration invitation input", () => {
  test("rejects self-invitations and privileged roles", () => {
    assert.equal(
      validateCollaborationInvitationInput(INVITER, INVITER, "creator"),
      "collaboration_invitation_invalid_invitee",
    );
    assert.equal(
      validateCollaborationInvitationInput(INVITER, INVITEE, "owner"),
      "collaboration_invitation_invalid_role",
    );
    assert.equal(
      validateCollaborationInvitationInput(INVITER, INVITEE, "admin"),
      "collaboration_invitation_invalid_role",
    );
  });

  test("accepts only existing non-privileged participant roles", () => {
    for (const role of ["creator", "client", "organization"]) {
      assert.equal(validateCollaborationInvitationInput(INVITER, INVITEE, role), undefined);
    }
  });
});

describe("collaboration invitation responses", () => {
  const pendingInvitation = { invitee_id: INVITEE, status: "pending" as const };

  test("only the intended invitee can accept or reject a pending invitation", () => {
    assert.equal(
      validateCollaborationInvitationResponse(INVITEE, pendingInvitation, "accepted"),
      undefined,
    );
    assert.equal(
      validateCollaborationInvitationResponse(INVITEE, pendingInvitation, "rejected"),
      undefined,
    );
    assert.equal(
      validateCollaborationInvitationResponse(INVITER, pendingInvitation, "accepted"),
      "collaboration_invitation_not_available",
    );
  });

  test("rejects responses to resolved invitations and invalid decisions", () => {
    assert.equal(
      validateCollaborationInvitationResponse(
        INVITEE,
        { ...pendingInvitation, status: "accepted" },
        "rejected",
      ),
      "collaboration_invitation_not_available",
    );
    assert.equal(
      validateCollaborationInvitationResponse(INVITEE, pendingInvitation, "owner"),
      "collaboration_invitation_invalid_response",
    );
  });

  test("turns invitation authorization failures into actionable messages", () => {
    assert.equal(
      collaborationErrorMessage("collaboration_invitation_not_authorized"),
      "You do not have permission to perform that collaboration action.",
    );
    assert.equal(
      collaborationErrorMessage("collaboration_invitation_duplicate_pending"),
      "This account already has access or a pending invitation.",
    );
  });
});
