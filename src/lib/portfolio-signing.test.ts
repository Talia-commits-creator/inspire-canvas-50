import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  handlePortfolioSigningRequest,
  type PortfolioSigningDependencies,
  type VisiblePortfolioRecord,
} from "../../supabase/functions/_shared/portfolio-signing.ts";

const OWNER_ID = "bcebb5ad-70ce-4ad3-a068-83210bcbeaa3";
const OTHER_OWNER_ID = "cbc55b82-b078-4135-a00f-f93d60511cf7";
const CREATOR_PROFILE_ID = "b90caac1-d0da-46be-8782-9dc8c26ebabe";
const ITEM_ID = "e3fd5b6b-9ff6-4bfc-ae13-8c37a806df10";
const MEDIA_PATH = `${OWNER_ID}/portfolio-work.webp`;

const publicItem = {
  id: ITEM_ID,
  title: "Public work",
  description: null,
  media_type: "image",
  media_path: MEDIA_PATH,
  thumbnail_path: null,
  external_url: null,
  is_featured: false,
  position: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  category: null,
};

function makeDependencies(
  overrides: Partial<PortfolioSigningDependencies> = {},
  records: VisiblePortfolioRecord[] = [
    {
      id: ITEM_ID,
      user_id: OWNER_ID,
      creator_profile_id: CREATOR_PROFILE_ID,
      visibility: "public",
      media_path: MEDIA_PATH,
      thumbnail_path: null,
    },
  ],
): PortfolioSigningDependencies & { signedPaths: string[] } {
  const signedPaths: string[] = [];
  return {
    signedPaths,
    listPublicPortfolio: async () => [publicItem],
    findOwner: async () => OWNER_ID,
    findPublicCreator: async () => CREATOR_PROFILE_ID,
    listVisibleItems: async () => records,
    createSignedUrls: async (paths) => {
      signedPaths.push(...paths);
      return paths.map((path) => ({
        path,
        signedUrl: `https://storage.example/signed/${encodeURIComponent(path)}`,
        error: null,
      }));
    },
    ...overrides,
  };
}

function request(body: unknown = { username: "creator" }) {
  return new Request("https://edge.example/portfolio-signing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("portfolio signing endpoint authorization", () => {
  test("rejects callers that have neither a user JWT nor the publishable key", async () => {
    const dependencies = makeDependencies();
    const response = await handlePortfolioSigningRequest(request(), "none", dependencies);

    assert.equal(response.status, 401);
    assert.deepEqual(dependencies.signedPaths, []);
  });

  test("rejects arbitrary storage paths and bucket names in the request", async () => {
    const dependencies = makeDependencies();
    const response = await handlePortfolioSigningRequest(
      request({ username: "creator", bucket: "avatars", path: MEDIA_PATH }),
      "publishable",
      dependencies,
    );

    assert.equal(response.status, 400);
    assert.deepEqual(dependencies.signedPaths, []);
  });

  test("does not sign a portfolio item that is no longer public", async () => {
    const privateRecord = {
      id: ITEM_ID,
      user_id: OWNER_ID,
      creator_profile_id: CREATOR_PROFILE_ID,
      visibility: "private",
      media_path: MEDIA_PATH,
      thumbnail_path: null,
    };
    const dependencies = makeDependencies({}, [privateRecord]);
    const response = await handlePortfolioSigningRequest(request(), "user", dependencies);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: [] });
    assert.deepEqual(dependencies.signedPaths, []);
  });

  test("does not sign items when the creator profile is no longer public", async () => {
    const dependencies = makeDependencies({ findPublicCreator: async () => null });
    const response = await handlePortfolioSigningRequest(request(), "user", dependencies);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: [] });
    assert.deepEqual(dependencies.signedPaths, []);
  });

  test("rejects a media path outside the creator's owner folder", async () => {
    const dependencies = makeDependencies({}, [
      {
        id: ITEM_ID,
        user_id: OWNER_ID,
        creator_profile_id: CREATOR_PROFILE_ID,
        visibility: "public",
        media_path: `${OTHER_OWNER_ID}/private.webp`,
        thumbnail_path: null,
      },
    ]);
    const response = await handlePortfolioSigningRequest(request(), "user", dependencies);

    assert.equal(response.status, 403);
    assert.deepEqual(dependencies.signedPaths, []);
  });

  test("signs only an authorized public object's validated path", async () => {
    const dependencies = makeDependencies();
    const response = await handlePortfolioSigningRequest(request(), "user", dependencies);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(
      body.items[0].media_url,
      `https://storage.example/signed/${encodeURIComponent(MEDIA_PATH)}`,
    );
    assert.equal("media_path" in body.items[0], false);
    assert.deepEqual(dependencies.signedPaths, [MEDIA_PATH]);
  });

  test("allows publishable-key callers to read public media without a user session", async () => {
    const dependencies = makeDependencies();
    const response = await handlePortfolioSigningRequest(request(), "publishable", dependencies);

    assert.equal(response.status, 200);
    assert.deepEqual(dependencies.signedPaths, [MEDIA_PATH]);
  });

  test("preserves public link portfolio items without signing storage objects", async () => {
    const linkItem = {
      ...publicItem,
      media_type: "link",
      media_path: null,
      external_url: "https://example.com/work",
    };
    const dependencies = makeDependencies(
      {
        listPublicPortfolio: async () => [linkItem],
      },
      [
        {
          id: ITEM_ID,
          user_id: OWNER_ID,
          creator_profile_id: CREATOR_PROFILE_ID,
          visibility: "public",
          media_path: null,
          thumbnail_path: null,
        },
      ],
    );
    const response = await handlePortfolioSigningRequest(request(), "publishable", dependencies);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.items[0].external_url, "https://example.com/work");
    assert.equal(body.items[0].media_url, null);
    assert.deepEqual(dependencies.signedPaths, []);
  });
});
