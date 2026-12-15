import { beforeEach, expect, mock, test } from "bun:test";

const OWNER = "cbc55b82-b078-4135-a00f-f93d60511cf7";
const OTHER = "bcebb5ad-70ce-4ad3-a068-83210bcbeaa3";
let rows = {};
let calls = [];
let filters = [];
const client = {
  from(table) {
    const query = {
      select() { return query; },
      in(column, value) {
        filters.push({ table, column, value });
        return query;
      },
      eq(column, value) {
        filters.push({ table, column, value });
        return query;
      },
      then(resolve) {
        return Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve);
      },
    };
    return query;
  },
  storage: {
    from(bucket) {
      return {
        async createSignedUrl(path, expiry) {
          calls.push({ bucket, path, expiry });
          return { data: { signedUrl: "https://example.com/signed" }, error: null };
        },
      };
    },
  },
};
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: client }));
const { publicCreatorAvatars, publicOrganizationLogos } = await import("./public-media.server");

beforeEach(() => { rows = {}; calls = []; filters = []; });

test("public creator receives an access-checked avatar URL without signing", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OWNER}/avatar.png` }];
  rows["creator_profiles"] = [{ user_id: OWNER }];
  expect((await publicCreatorAvatars(["creator"])).get("creator")).toBe("/api/media/creator-avatar/creator");
  expect(calls).toHaveLength(0);
  expect(filters).toContainEqual({ table: "creator_profiles", column: "visibility", value: "public" });
});

test("foreign-owner avatar paths produce no public URL", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OTHER}/avatar.png` }];
  rows["creator_profiles"] = [{ user_id: OWNER }];
  expect((await publicCreatorAvatars(["creator"])).size).toBe(0);
  expect(calls).toHaveLength(0);
});

test("private creators produce no public avatar URL", async () => {
  rows["profiles"] = [{ id: OWNER, username: "creator", avatar_url: `${OWNER}/avatar.png` }];
  expect((await publicCreatorAvatars(["creator"])).size).toBe(0);
  expect(calls).toHaveLength(0);
});

test("public organization receives an access-checked logo URL without signing", async () => {
  rows["organizations"] = [{ id: "organization", owner_id: OWNER, logo_path: `${OWNER}/logo.png` }];
  expect((await publicOrganizationLogos(["organization"])).get("organization")).toBe("/api/media/organization-logo/organization");
  expect(calls).toHaveLength(0);
  expect(filters).toContainEqual({ table: "organizations", column: "visibility", value: "public" });
});

test("foreign-owner organization logo paths produce no public URL", async () => {
  rows["organizations"] = [{ id: "organization", owner_id: OWNER, logo_path: `${OTHER}/logo.png` }];
  expect((await publicOrganizationLogos(["organization"])).size).toBe(0);
  expect(calls).toHaveLength(0);
});

test("private organizations excluded by the query produce no public URL", async () => {
  expect((await publicOrganizationLogos(["organization"])).size).toBe(0);
  expect(filters).toContainEqual({ table: "organizations", column: "visibility", value: "public" });
  expect(calls).toHaveLength(0);
});
