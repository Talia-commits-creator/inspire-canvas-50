import assert from "node:assert/strict";
import test from "node:test";

import { validateOwnedStoragePath } from "./storage-ownership.ts";

const ownerId = "123e4567-e89b-12d3-a456-426614174000";
const otherOwnerId = "223e4567-e89b-12d3-a456-426614174000";

test("accepts owner-prefixed and nested storage paths", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, ownerId), `${ownerId}/image.jpg`);
  assert.equal(
    validateOwnedStoragePath(`${ownerId}/portfolio/2026/image.jpg`, ownerId),
    `${ownerId}/portfolio/2026/image.jpg`,
  );
});

test("rejects paths that do not belong to the owner", () => {
  assert.equal(validateOwnedStoragePath(`${otherOwnerId}/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, otherOwnerId), null);
});

test("rejects missing owner IDs and empty paths", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, ""), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, undefined), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, null), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg`, "not-a-uuid"), null);
  assert.equal(validateOwnedStoragePath("", ownerId), null);
  assert.equal(validateOwnedStoragePath(null, ownerId), null);
  assert.equal(validateOwnedStoragePath(undefined, ownerId), null);
});

test("rejects absolute URLs and paths with backslashes", () => {
  assert.equal(
    validateOwnedStoragePath(`https://storage.example/${ownerId}/image.jpg`, ownerId),
    null,
  );
  assert.equal(validateOwnedStoragePath(`${ownerId}\\image.jpg`, ownerId), null);
});

test("rejects empty and traversal path segments", () => {
  assert.equal(validateOwnedStoragePath(`/${ownerId}/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}//image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg/`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/./image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/../image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/file..jpg`, ownerId), null);
});

test("rejects encoded and multiply encoded separators and traversal", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/folder%2fother/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/folder%5Cother/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/folder%252fother/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/folder%255Cother/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/%2e/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/%2e%2e/image.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/%252e%252e/image.jpg`, ownerId), null);
});

test("rejects query strings, fragments, and encoded equivalents", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg?download=1`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image.jpg#preview`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image%3F.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image%23.jpg`, ownerId), null);
});

test("rejects malformed percent-encoded segments", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/image%.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/image%GG.jpg`, ownerId), null);
});

test("rejects malformed path segments", () => {
  assert.equal(validateOwnedStoragePath(`${ownerId}/white space.jpg`, ownerId), null);
  assert.equal(validateOwnedStoragePath(`${ownerId}/café.jpg`, ownerId), null);
});
