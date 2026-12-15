const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[a-z0-9_-]{3,40}$/;

export type PublicMediaTarget =
  | { kind: "creator-avatar"; username: string }
  | { kind: "organization-logo"; organizationId: string }
  | { kind: "portfolio"; itemId: string; asset: "media" | "thumbnail" };

export function creatorAvatarMediaUrl(username: string) {
  return `/api/media/creator-avatar/${encodeURIComponent(username)}`;
}

export function organizationLogoMediaUrl(organizationId: string) {
  return `/api/media/organization-logo/${encodeURIComponent(organizationId)}`;
}

export function portfolioMediaUrl(itemId: string, asset: "media" | "thumbnail") {
  return `/api/media/portfolio/${encodeURIComponent(itemId)}/${asset}`;
}

export function parsePublicMediaPath(path: string): PublicMediaTarget | null {
  if (path.length > 300) return null;
  const parts = path.split("/");

  try {
    if (parts.length === 2 && parts[0] === "creator-avatar") {
      const username = decodeURIComponent(parts[1] ?? "").toLowerCase();
      return USERNAME_PATTERN.test(username) ? { kind: "creator-avatar", username } : null;
    }
    if (parts.length === 2 && parts[0] === "organization-logo") {
      const organizationId = decodeURIComponent(parts[1] ?? "");
      return UUID_PATTERN.test(organizationId)
        ? { kind: "organization-logo", organizationId }
        : null;
    }
    if (parts.length === 3 && parts[0] === "portfolio") {
      const itemId = decodeURIComponent(parts[1] ?? "");
      const asset = parts[2];
      return UUID_PATTERN.test(itemId) && (asset === "media" || asset === "thumbnail")
        ? { kind: "portfolio", itemId, asset }
        : null;
    }
  } catch {
    return null;
  }

  return null;
}
