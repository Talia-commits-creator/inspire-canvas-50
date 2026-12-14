import { withSupabase } from "npm:@supabase/server@1";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  handlePortfolioSigningRequest,
  type PortfolioSigningDependencies,
} from "../_shared/portfolio-signing.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function createDependencies(
  supabase: SupabaseClient,
  supabaseAdmin: SupabaseClient,
): PortfolioSigningDependencies {
  return {
    async listPublicPortfolio(username) {
      const { data, error } = await supabase.rpc("get_public_portfolio", {
        _username: username,
      });
      if (error) throw error;
      return data;
    },
    async findOwner(username) {
      const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
    async findPublicCreator(ownerId) {
      const { data, error } = await supabaseAdmin
        .from("creator_profiles")
        .select("id")
        .eq("user_id", ownerId)
        .eq("visibility", "public")
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
    async listVisibleItems(ids, ownerId, creatorProfileId) {
      const { data, error } = await supabaseAdmin
        .from("portfolio_items")
        .select("id, user_id, creator_profile_id, visibility, media_path, thumbnail_path")
        .in("id", ids)
        .eq("user_id", ownerId)
        .eq("creator_profile_id", creatorProfileId)
        .eq("visibility", "public");
      if (error) throw error;
      return data ?? [];
    },
    async createSignedUrls(paths) {
      const { data, error } = await supabaseAdmin.storage
        .from("portfolio")
        // Legacy clients only: current app pages use privacy-checked media URLs.
        .createSignedUrls(paths, 60);
      if (error) throw error;
      return (data ?? []).map(({ path, signedUrl, error: signingError }) => ({
        path,
        signedUrl,
        error: signingError,
      }));
    },
  };
}

const handleRequest = withSupabase({ auth: ["user", "publishable"] }, async (request, context) => {
  try {
    return await handlePortfolioSigningRequest(
      request,
      context.authMode,
      createDependencies(
        context.supabase as SupabaseClient,
        context.supabaseAdmin as SupabaseClient,
      ),
    );
  } catch (error) {
    console.error("Portfolio signing failed.", error);
    return Response.json(
      { error: "portfolio_media_unavailable" },
      { status: 500, headers: CORS_HEADERS },
    );
  }
});

export default {
  fetch: async (request: Request) => {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: CORS_HEADERS });
    }

    const response = await handleRequest(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(CORS_HEADERS)) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
