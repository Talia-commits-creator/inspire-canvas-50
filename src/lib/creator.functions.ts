import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { CreatorListItem, PublicCreatorProfile } from "@/lib/creator";

function publicClient() {
  const url = process.env["SUPABASE_URL"]!;
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, publishableKey, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.delete("Authorization");
        headers.set("apikey", publishableKey);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Public creator profile lookup. The database function only returns rows whose
 * creator profile visibility is `public`, so private profiles are never exposed.
 */
export const getPublicCreatorProfile = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ username: z.string().min(1).max(40) }).parse(data))
  .handler(async ({ data }): Promise<PublicCreatorProfile | null> => {
    const { data: row, error } = await publicClient().rpc("get_public_creator_profile", {
      _username: data.username,
    });
    if (error) throw new Error(error.message);
    if (!row) return null;

    const result = row as unknown as PublicCreatorProfile & {
      avatar_path?: string | null;
      creator: PublicCreatorProfile["creator"] & { id?: string };
    };
    const { avatar_path: _ignoredAvatarPath, creator, ...profile } = result;
    const { id: _ignoredCreatorId, ...publicCreator } = creator;
    const { publicCreatorAvatars } = await import("@/lib/public-media.server");
    const avatars = await publicCreatorAvatars([profile.username]);
    return {
      ...profile,
      creator: publicCreator,
      avatar_url: avatars.get(profile.username) ?? null,
    } as PublicCreatorProfile;
  });

/** Public creator directory. Foundation only — no search or ranking yet. */
export const listPublicCreators = createServerFn({ method: "GET" }).handler(
  async (): Promise<CreatorListItem[]> => {
    const { data, error } = await publicClient().rpc("list_public_creators", { _limit: 24 });
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as (CreatorListItem & { avatar_path?: string | null })[];
    if (rows.length === 0) return [];

    const { publicCreatorAvatars } = await import("@/lib/public-media.server");
    const avatars = await publicCreatorAvatars(rows.map((creator) => creator.username));
    return rows.map(({ avatar_path: _avatarPath, ...creator }) => ({
      ...creator,
      avatar_url: avatars.get(creator.username) ?? null,
    }));
  },
);
