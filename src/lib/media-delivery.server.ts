import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { validateOwnedStoragePath } from "@/lib/storage-ownership";
import type { PublicMediaTarget } from "@/lib/media-urls";

function mediaNotFound() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "no-store, private, max-age=0" },
  });
}

async function publicCreatorOwnsAvatar(username: string) {
  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, avatar_url")
    .eq("username", username)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;

  const { data: creator, error: creatorError } = await supabaseAdmin
    .from("creator_profiles")
    .select("id")
    .eq("user_id", profile.id)
    .eq("visibility", "public")
    .maybeSingle();
  if (creatorError) throw creatorError;
  if (!creator) return null;

  return validateOwnedStoragePath(profile.avatar_url, profile.id);
}

async function publicOrganizationOwnsLogo(organizationId: string) {
  const { data: organization, error } = await supabaseAdmin
    .from("organizations")
    .select("owner_id, logo_path")
    .eq("id", organizationId)
    .eq("visibility", "public")
    .maybeSingle();
  if (error) throw error;
  if (!organization) return null;
  return validateOwnedStoragePath(organization.logo_path, organization.owner_id);
}

async function publicCreatorOwnsPortfolioAsset(itemId: string, asset: "media" | "thumbnail") {
  const { data: item, error } = await supabaseAdmin
    .from("portfolio_items")
    .select("user_id, creator_profile_id, media_path, thumbnail_path")
    .eq("id", itemId)
    .eq("visibility", "public")
    .maybeSingle();
  if (error) throw error;
  if (!item) return null;

  const { data: creator, error: creatorError } = await supabaseAdmin
    .from("creator_profiles")
    .select("id")
    .eq("id", item.creator_profile_id)
    .eq("user_id", item.user_id)
    .eq("visibility", "public")
    .maybeSingle();
  if (creatorError) throw creatorError;
  if (!creator) return null;

  return validateOwnedStoragePath(
    asset === "thumbnail" ? item.thumbnail_path : item.media_path,
    item.user_id,
  );
}

/**
 * Revalidates public visibility and database ownership on every request. The
 * short-lived storage URL stays server-side and is never returned to callers.
 */
export async function deliverPublicMedia(target: PublicMediaTarget, range?: string | null) {
  let bucket: "avatars" | "organization_logos" | "portfolio";
  let path: string | null;

  if (target.kind === "creator-avatar") {
    bucket = "avatars";
    path = await publicCreatorOwnsAvatar(target.username);
  } else if (target.kind === "organization-logo") {
    bucket = "organization_logos";
    path = await publicOrganizationOwnsLogo(target.organizationId);
  } else {
    bucket = "portfolio";
    path = await publicCreatorOwnsPortfolioAsset(target.itemId, target.asset);
  }

  if (!path) return mediaNotFound();

  const { data: signed, error: signingError } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUrl(path, 60);
  if (signingError || !signed?.signedUrl) return mediaNotFound();

  const headers = new Headers();
  if (range && range.length <= 100 && range.startsWith("bytes=")) {
    headers.set("Range", range);
  }
  const upstream = await fetch(signed.signedUrl, { headers, cache: "no-store" });
  if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
    return mediaNotFound();
  }

  const responseHeaders = new Headers({
    "Cache-Control": "no-store, private, max-age=0",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of [
    "accept-ranges",
    "content-length",
    "content-range",
    "content-type",
    "etag",
    "last-modified",
  ]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
