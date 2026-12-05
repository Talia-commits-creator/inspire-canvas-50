import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { PublicPortfolioItem } from "@/lib/portfolio";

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

const publicPortfolioItemSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    description: z.string().nullable(),
    media_type: z.enum(["image", "video", "audio", "link"]),
    media_url: z.string().nullable(),
    thumbnail_url: z.string().nullable(),
    external_url: z.string().nullable(),
    is_featured: z.boolean(),
    position: z.number(),
    created_at: z.string(),
    category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  })
  .strict();

/**
 * Public portfolio for a creator. Media lives in a private bucket, so paths are
 * exchanged for short-lived signed URLs by the secure Edge Function.
 */
export const getPublicPortfolio = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ username: z.string().min(1).max(40) }).parse(data))
  .handler(async ({ data }): Promise<PublicPortfolioItem[]> => {
    const { data: rows, error } = await publicClient().rpc("get_public_portfolio", {
      _username: data.username,
    });
    if (error) throw new Error(error.message);

    const items = (rows ?? []) as unknown as (Omit<
      PublicPortfolioItem,
      "media_url" | "thumbnail_url"
    > & {
      media_path: string | null;
      thumbnail_path: string | null;
    })[];
    if (items.length === 0) return [];

    if (
      items.every(
        ({ media_type, media_path, thumbnail_path }) =>
          media_type === "link" && !media_path && !thumbnail_path,
      )
    ) {
      return items.map(({ media_path: _mediaPath, thumbnail_path: _thumbnailPath, ...item }) => ({
        ...item,
        media_url: null,
        thumbnail_url: null,
      }));
    }

    const supabaseUrl = process.env["SUPABASE_URL"];
    const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!supabaseUrl || !publishableKey) {
      throw new Error("Supabase configuration is unavailable for portfolio media.");
    }

    const headers = new Headers({
      apikey: publishableKey,
      "content-type": "application/json",
    });
    const authorization = getRequestHeader("Authorization");
    if (authorization?.startsWith("Bearer ")) {
      headers.set("Authorization", authorization);
    }

    const response = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/portfolio-signing`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ username: data.username }),
      },
    );
    if (!response.ok) {
      throw new Error(`Portfolio media signing failed (${response.status}).`);
    }

    const result = z
      .object({ items: publicPortfolioItemSchema.array() })
      .strict()
      .parse(await response.json());
    return result.items;
  });
