import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  creatorAvatarMediaUrl,
  organizationLogoMediaUrl,
  parsePublicMediaPath,
  portfolioMediaUrl,
} from "./media-urls";

const OWNER = "cbc55b82-b078-4135-a00f-f93d60511cf7";
const ITEM = "e3fd5b6b-9ff6-4bfc-ae13-8c37a806df10";

describe("public media URLs", () => {
  test("build stable app URLs without storage paths or signed tokens", () => {
    assert.equal(creatorAvatarMediaUrl("creator"), "/api/media/creator-avatar/creator");
    assert.equal(organizationLogoMediaUrl(OWNER), `/api/media/organization-logo/${OWNER}`);
    assert.equal(portfolioMediaUrl(ITEM, "thumbnail"), `/api/media/portfolio/${ITEM}/thumbnail`);
  });

  test("parse only supported public media targets", () => {
    assert.deepEqual(parsePublicMediaPath("creator-avatar/creator"), {
      kind: "creator-avatar",
      username: "creator",
    });
    assert.deepEqual(parsePublicMediaPath(`portfolio/${ITEM}/media`), {
      kind: "portfolio",
      itemId: ITEM,
      asset: "media",
    });
    assert.equal(parsePublicMediaPath(`portfolio/${ITEM}/source`), null);
    assert.equal(parsePublicMediaPath("creator-avatar/not valid"), null);
    assert.equal(parsePublicMediaPath(`organization-logo/not-a-uuid`), null);
    assert.equal(parsePublicMediaPath(`avatars/${OWNER}/private.png`), null);
  });
});
