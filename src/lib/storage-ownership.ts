const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SEGMENT_PATTERN = /^[a-zA-Z0-9._-]+$/;
const ABSOLUTE_URL_PATTERN = /^[a-z][a-z\d+.-]*:/i;

/**
 * Validates that a private storage object path strictly belongs to the
 * authoritative owner's top-level UUID folder (`<ownerId>/<file>`).
 * Returns the validated path or `null` when missing, malformed, or cross-owner.
 */
export function validateOwnedStoragePath(
  path: string | null | undefined,
  ownerId: string | null | undefined,
): string | null {
  if (typeof path !== "string" || typeof ownerId !== "string") return null;
  if (!UUID_PATTERN.test(ownerId)) return null;
  if (!path || path !== path.trim()) return null;
  if (
    path.includes("\\") ||
    path.includes("%") ||
    path.includes("?") ||
    path.includes("#") ||
    ABSOLUTE_URL_PATTERN.test(path)
  ) {
    return null;
  }
  if (path.startsWith("/") || path.endsWith("/") || path.includes("//")) return null;

  const segments = path.split("/");
  if (segments.length < 2) return null;

  const expectedFolder = ownerId.toLowerCase();
  if (segments[0] !== expectedFolder) return null;

  for (let i = 1; i < segments.length; i += 1) {
    const segment = segments[i];
    if (
      !segment ||
      segment === "." ||
      segment.includes("..") ||
      !SAFE_SEGMENT_PATTERN.test(segment)
    ) {
      return null;
    }
  }

  return path;
}