import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { validateOwnedStoragePath } from "./storage-ownership.ts";

const USER_A = "bcebb5ad-70ce-4ad3-a068-83210bcbeaa3";
const USER_B = "cbc55b82-b078-4135-a00f-f93d60511cf7";

describe("validateOwnedStoragePath", () => {
  test("accepts a user's own avatar path", () => {
    const path = `${USER_A}/avatar-1786255802552.png`;
    assert.equal(validateOwnedStoragePath(path, USER_A), path);
  });

  test("rejects a different user's avatar path", () => {
    const otherPath = `${USER_B}/avatar-1786255802552.png`;
    assert.equal(validateOwnedStoragePath(otherPath, USER_A), null);
  });

  test("accepts an organisation owner's own logo path", () => {
    const path = `${USER_A}/logo-1786255802552.webp`;
    assert.equal(validateOwnedStoragePath(path, USER_A), path);
  });

  test("rejects a different owner's organisation logo path", () => {
    const otherPath = `${USER_B}/logo-1786255802552.png`;
    assert.equal(validateOwnedStoragePath(otherPath, USER_A), null);
  });

  test("rejects missing, traversal, encoded, or malformed paths", () => {
    const invalidPaths: (string | null | undefined)[] = [
      null,
      undefined,
      "",
      "   ",
      USER_A,
      `${USER_A}/`,
      `/${USER_A}/avatar.png`,
      `${USER_A}//avatar.png`,
      `${USER_A}/../${USER_B}/avatar.png`,
      `${USER_A}/./avatar.png`,
      `${USER_A}/%2e%2e/${USER_B}/avatar.png`,
      `${USER_A}\\avatar.png`,
      `${USER_A}/avatar.png?download=1`,
      `${USER_A}/avatar.png#frag`,
      ` ${USER_A}/avatar.png`,
      `https://example.com/${USER_A}/avatar.png`,
    ];

    for (const bad of invalidPaths) {
      assert.equal(validateOwnedStoragePath(bad, USER_A), null);
    }
    assert.equal(validateOwnedStoragePath(`${USER_A}/avatar.png`, null), null);
    assert.equal(validateOwnedStoragePath(`${USER_A}/avatar.png`, "not-a-uuid"), null);
  });
});