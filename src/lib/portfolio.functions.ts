import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { PublicPortfolioItem } from "@/lib/portfolio";
import { portfolioMediaUrl } from "@/lib/media-urls";
import { validateOwnedStoragePath } from "@/lib/storage-ownership";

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

const publicPortfolioRowSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    description: z.string().nullable(),
    media_type: z.enum(["image", "video", "audio", "link"]),
    media_path: z.string().nullable(),
    thumbnail_path: z.string().nullable(),
    external_url: z.string().nullable(),
    is_featured: z.boolean(),
    position: z.number(),
    created_at: z.string(),
    category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  })
  .strict();

/**
 * Public portfolio for a creator. Private storage paths are never returned:
 * callers receive app URLs that revalidate visibility and ownership per request.
 */
export const getPublicPortfolio = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ username: z.string().min(1).max(40) }).parse(data))
  .handler(async ({ data }): Promise<PublicPortfolioItem[]> => {
    const username = data.username.trim().toLowerCase();
    const { data: rows, error } = await publicClient().rpc("get_public_portfolio", {
      _username: username,
    });
    if (error) throw new Error(error.message);

    const items = publicPortfolioRowSchema.array().parse(rows ?? []);
    if (items.length === 0) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: owner, error: ownerError } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (ownerError) throw ownerError;
    if (!owner) return [];

    const { data: creator, error: creatorError } = await supabaseAdmin
      .from("creator_profiles")
      .select("id")
      .eq("user_id", owner.id)
      .eq("visibility", "public")
      .maybeSingle();
    if (creatorError) throw creatorError;
    if (!creator) return [];

    const { data: currentItems, error: itemsError } = await supabaseAdmin
      .from("portfolio_items")
      .select("id, user_id, creator_profile_id, visibility, media_path, thumbnail_path")
      .in("id", items.map(({ id }) => id))
      .eq("user_id", owner.id)
      .eq("creator_profile_id", creator.id)
      .eq("visibility", "public");
    if (itemsError) throw itemsError;

    const visibleById = new Map((currentItems ?? []).map((item) => [item.id, item]));
    return items.flatMap((item) => {
      const current = visibleById.get(item.id);
      if (!current || current.visibility !== "public") return [];

      const mediaPath = current.media_path
        ? validateOwnedStoragePath(current.media_path, owner.id)
        : null;
      const thumbnailPath = current.thumbnail_path
        ? validateOwnedStoragePath(current.thumbnail_path, owner.id)
        : null;
      if (
        (current.media_path && !mediaPath) ||
        (current.thumbnail_path && !thumbnailPath) ||
        (item.media_type !== "link" && !mediaPath)
      ) {
        throw new Error("invalid_portfolio_storage_path");
      }

      const { media_path: _mediaPath, thumbnail_path: _thumbnailPath, ...publicItem } = item;
      return [{
        ...publicItem,
        media_url:
          item.media_type !== "link" && mediaPath ? portfolioMediaUrl(item.id, "media") : null,
        thumbnail_url: thumbnailPath ? portfolioMediaUrl(item.id, "thumbnail") : null,
      }];
    });
  });
