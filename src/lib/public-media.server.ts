import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { validateOwnedStoragePath } from "@/lib/storage-ownership";
import { creatorAvatarMediaUrl, organizationLogoMediaUrl } from "@/lib/media-urls";

// Call only after a public RPC has selected the requested entities. Recheck
// visibility here and use database ownership, never a path supplied by callers.
// The returned app URLs revalidate access again on every media request.
export async function publicCreatorAvatars(usernames: string[]) {
  const urls = new Map<string, string>();
  if (usernames.length === 0) return urls;
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, username, avatar_url")
    .in("username", usernames);
  if (error) throw new Error("Unable to load public creator photos.");
  if (!data?.length) return urls;
  const { data: creators, error: creatorError } = await supabaseAdmin
    .from("creator_profiles")
    .select("user_id")
    .in("user_id", data.map((profile) => profile.id))
    .eq("visibility", "public");
  if (creatorError) throw new Error("Unable to verify public creator photos.");
  const publicOwners = new Set((creators ?? []).map((creator) => creator.user_id));
  for (const profile of data) {
    if (!publicOwners.has(profile.id)) continue;
    const path = validateOwnedStoragePath(profile.avatar_url, profile.id);
    if (path) urls.set(profile.username, creatorAvatarMediaUrl(profile.username));
  }
  return urls;
}

export async function publicOrganizationLogos(ids: string[]) {
  const urls = new Map<string, string>();
  if (ids.length === 0) return urls;
  const { data, error } = await supabaseAdmin
    .from("organizations")
    .select("id, owner_id, logo_path")
    .in("id", ids)
    .eq("visibility", "public");
  if (error) throw new Error("Unable to load public organization logos.");
  for (const organization of data ?? []) {
    const path = validateOwnedStoragePath(organization.logo_path, organization.owner_id);
    if (path) urls.set(organization.id, organizationLogoMediaUrl(organization.id));
  }
  return urls;
}
