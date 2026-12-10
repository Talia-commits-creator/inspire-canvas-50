import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { PublicProfile } from "@/lib/profile";

/** Public profile lookup; private avatar paths are intentionally not exposed. */
export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ username: z.string().min(1).max(40) }).parse(data))
  .handler(async ({ data }): Promise<PublicProfile | null> => {
    const url = process.env["SUPABASE_URL"]!;
    const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"]!;

    const client = createClient<Database>(url, publishableKey, {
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

    const { data: creatorProfile, error: creatorProfileError } = await client.rpc(
      "get_public_creator_profile",
      { _username: data.username },
    );
    if (creatorProfileError) throw new Error(creatorProfileError.message);
    if (!creatorProfile) return null;

    const { data: rows, error } = await client.rpc("get_public_profile", {
      _username: data.username,
    });
    if (error) throw new Error(error.message);

    const profile = (rows as PublicProfile[] | null)?.[0];
    if (!profile) return null;

    const { publicCreatorAvatars } = await import("@/lib/public-media.server");
    const avatars = await publicCreatorAvatars([profile.username]);
    return { ...profile, avatar_url: avatars.get(profile.username) ?? null };
  });
