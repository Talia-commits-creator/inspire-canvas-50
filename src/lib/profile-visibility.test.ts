import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { hasPublicCreatorProfile } from "./profile-visibility.ts";

describe("hasPublicCreatorProfile", () => {
  test("allows only public creator profiles", () => {
    assert.equal(hasPublicCreatorProfile({ visibility: "public" }), true);
    assert.equal(hasPublicCreatorProfile({ visibility: "private" }), false);
    assert.equal(hasPublicCreatorProfile(null), false);
    assert.equal(hasPublicCreatorProfile(undefined), false);
  });
});
