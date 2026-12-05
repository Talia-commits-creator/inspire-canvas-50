import type { CreatorProfile } from "./creator";

export function hasPublicCreatorProfile(
  profile: Pick<CreatorProfile, "visibility"> | null | undefined,
): boolean {
  return profile?.visibility === "public";
}
