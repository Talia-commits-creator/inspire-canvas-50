import { afterAll, beforeEach, expect, mock, test } from "bun:test";

const OWNER = "cbc55b82-b078-4135-a00f-f93d60511cf7";
const OTHER = "bcebb5ad-70ce-4ad3-a068-83210bcbeaa3";
const CREATOR = "b90caac1-d0da-46be-8782-9dc8c26ebabe";
const ITEM = "e3fd5b6b-9ff6-4bfc-ae13-8c37a806df10";
const ORGANIZATION = "0a704323-32bb-4d2f-a493-2b128796973f";
let rows = {};
let signedCalls = [];
let fetchCalls = [];
const originalFetch = globalThis.fetch;

const client = {
  from(table) {
    let matches = [...(rows[table] ?? [])];
    const query = {
      select() { return query; },
      eq(column, value) {
        matches = matches.filter((row) => row[column] === value);
        return query;
      },
      async maybeSingle() { return { data: matches[0] ?? null, error: null }; },
    };
    return query;
  },
  storage: {
    from(bucket) {
      return {
        async createSignedUrl(path, expiry) {
          signedCalls.push({ bucket, path, expiry });
          return { data: { signedUrl: `https://storage.internal/${bucket}/${path}` }, error: null };
        },
      };
    },
  },
};
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: client }));
globalThis.fetch = mock(async (input, init) => {
  fetchCalls.push({ input, init });
  return new Response("media", {
    status: 200,
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
  });
});
const { deliverPublicMedia } = await import("./media-delivery.server");

beforeEach(() => {
  rows = {};
  signedCalls = [];
  fetchCalls = [];
});
afterAll(() => { globalThis.fetch = originalFetch; });

test("a public avatar is streamed with no-store and its storage URL stays server-side", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OWNER}/avatar.png` }];
  rows["creator_profiles"] = [{ id: CREATOR, user_id: OWNER, visibility: "public" }];
  const response = await deliverPublicMedia({ kind: "creator-avatar", username: "creator" });
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("media");
  expect(response.headers.get("cache-control")).toBe("no-store, private, max-age=0");
  expect(signedCalls).toEqual([{ bucket: "avatars", path: `${OWNER}/avatar.png`, expiry: 60 }]);
  expect(fetchCalls).toHaveLength(1);
});

test("a private creator avatar is not found and never signed", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OWNER}/avatar.png` }];
  rows["creator_profiles"] = [{ id: CREATOR, user_id: OWNER, visibility: "private" }];
  const response = await deliverPublicMedia({ kind: "creator-avatar", username: "creator" });
  expect(response.status).toBe(404);
  expect(signedCalls).toHaveLength(0);
  expect(fetchCalls).toHaveLength(0);
});

test("a foreign-owner avatar path is rejected", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OTHER}/avatar.png` }];
  rows["creator_profiles"] = [{ id: CREATOR, user_id: OWNER, visibility: "public" }];
  expect((await deliverPublicMedia({ kind: "creator-avatar", username: "creator" })).status).toBe(404);
  expect(signedCalls).toHaveLength(0);
});

test("a public organization logo is available but a private one is withdrawn", async () => {
  rows["organizations"] = [{ id: ORGANIZATION, owner_id: OWNER, logo_path: `${OWNER}/logo.png`, visibility: "public" }];
  expect((await deliverPublicMedia({ kind: "organization-logo", organizationId: ORGANIZATION })).status).toBe(200);
  rows["organizations"][0].visibility = "private";
  expect((await deliverPublicMedia({ kind: "organization-logo", organizationId: ORGANIZATION })).status).toBe(404);
  expect(signedCalls).toHaveLength(1);
});

test("public portfolio media is available and making it private blocks later requests", async () => {
  rows["portfolio_items"] = [{ id: ITEM, user_id: OWNER, creator_profile_id: CREATOR, media_path: `${OWNER}/work.png`, thumbnail_path: null, visibility: "public" }];
  rows["creator_profiles"] = [{ id: CREATOR, user_id: OWNER, visibility: "public" }];
  expect((await deliverPublicMedia({ kind: "portfolio", itemId: ITEM, asset: "media" })).status).toBe(200);
  rows["portfolio_items"][0].visibility = "private";
  expect((await deliverPublicMedia({ kind: "portfolio", itemId: ITEM, asset: "media" })).status).toBe(404);
  expect(signedCalls).toHaveLength(1);
});

test("portfolio media is blocked when its creator becomes private", async () => {
  rows["portfolio_items"] = [{ id: ITEM, user_id: OWNER, creator_profile_id: CREATOR, media_path: `${OWNER}/work.png`, thumbnail_path: null, visibility: "public" }];
  rows["creator_profiles"] = [{ id: CREATOR, user_id: OWNER, visibility: "private" }];
  expect((await deliverPublicMedia({ kind: "portfolio", itemId: ITEM, asset: "media" })).status).toBe(404);
  expect(signedCalls).toHaveLength(0);
});
