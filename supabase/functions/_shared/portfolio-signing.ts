import { validateOwnedStoragePath } from "./storage-ownership.ts";

type PublicPortfolioRow = {
  id: string;
  title: string;
  description: string | null;
  media_type: "image" | "video" | "audio" | "link";
  media_path: string | null;
  thumbnail_path: string | null;
  external_url: string | null;
  is_featured: boolean;
  position: number;
  created_at: string;
  category: { slug: string; name: string } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPortfolioRow(value: unknown): value is PublicPortfolioRow {
  if (!isRecord(value)) return false;
  const category = value.category;
  return (
    typeof value.id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) &&
    typeof value.title === "string" &&
    (typeof value.description === "string" || value.description === null) &&
    (value.media_type === "image" ||
      value.media_type === "video" ||
      value.media_type === "audio" ||
      value.media_type === "link") &&
    (typeof value.media_path === "string" || value.media_path === null) &&
    (typeof value.thumbnail_path === "string" || value.thumbnail_path === null) &&
    (typeof value.external_url === "string" || value.external_url === null) &&
    typeof value.is_featured === "boolean" &&
    typeof value.position === "number" &&
    Number.isFinite(value.position) &&
    typeof value.created_at === "string" &&
    (category === null ||
      (isRecord(category) &&
        typeof category.slug === "string" &&
        typeof category.name === "string"))
  );
}

function parsePortfolioRows(value: unknown): PublicPortfolioRow[] {
  if (!Array.isArray(value) || !value.every(isPortfolioRow)) {
    throw new PortfolioSigningError("invalid_public_portfolio_response", 500);
  }
  return value;
}

function parseUsername(input: unknown): string | null {
  if (!isRecord(input) || Object.keys(input).length !== 1 || typeof input.username !== "string") {
    return null;
  }
  const username = input.username.trim();
  return username.length > 0 && username.length <= 40 ? username : null;
}

export type VisiblePortfolioRecord = {
  id: string;
  user_id: string;
  creator_profile_id: string;
  visibility: string;
  media_path: string | null;
  thumbnail_path: string | null;
};

export type SignedPortfolioObject = {
  path: string | null;
  signedUrl: string | null;
  error: string | null;
};

export type PortfolioSigningDependencies = {
  listPublicPortfolio(username: string): Promise<unknown>;
  findOwner(username: string): Promise<string | null>;
  findPublicCreator(ownerId: string): Promise<string | null>;
  listVisibleItems(
    ids: string[],
    ownerId: string,
    creatorProfileId: string,
  ): Promise<VisiblePortfolioRecord[]>;
  createSignedUrls(paths: string[]): Promise<SignedPortfolioObject[]>;
};

export class PortfolioSigningError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export async function resolvePublicPortfolio(
  username: string,
  dependencies: PortfolioSigningDependencies,
) {
  const normalizedUsername = username.trim().toLowerCase();
  const items = parsePortfolioRows(await dependencies.listPublicPortfolio(normalizedUsername));
  if (items.length === 0) return [];

  const ownerId = await dependencies.findOwner(normalizedUsername);
  if (!ownerId) return [];

  const creatorProfileId = await dependencies.findPublicCreator(ownerId);
  if (!creatorProfileId) return [];

  const currentItems = await dependencies.listVisibleItems(
    items.map(({ id }) => id),
    ownerId,
    creatorProfileId,
  );
  const visibleById = new Map(currentItems.map((item) => [item.id, item]));
  const visibleItems: {
    item: PublicPortfolioRow;
    mediaPath: string | null;
    thumbnailPath: string | null;
  }[] = [];
  const paths = new Set<string>();

  for (const item of items) {
    const current = visibleById.get(item.id);
    if (
      !current ||
      current.user_id !== ownerId ||
      current.creator_profile_id !== creatorProfileId ||
      current.visibility !== "public"
    ) {
      continue;
    }

    const mediaPath = current.media_path
      ? validateOwnedStoragePath(current.media_path, ownerId)
      : null;
    const thumbnailPath = current.thumbnail_path
      ? validateOwnedStoragePath(current.thumbnail_path, ownerId)
      : null;
    if (
      (current.media_path && !mediaPath) ||
      (current.thumbnail_path && !thumbnailPath) ||
      (item.media_type !== "link" && !mediaPath)
    ) {
      throw new PortfolioSigningError("invalid_portfolio_storage_path", 403);
    }

    if (item.media_type !== "link" && mediaPath) paths.add(mediaPath);
    if (thumbnailPath) paths.add(thumbnailPath);
    visibleItems.push({ item, mediaPath, thumbnailPath });
  }

  if (visibleItems.length === 0) return [];

  const signedUrls = new Map<string, string>();
  if (paths.size > 0) {
    const results = await dependencies.createSignedUrls([...paths]);
    for (const result of results) {
      if (result.error || !result.path || !result.signedUrl || !paths.has(result.path)) {
        throw new PortfolioSigningError("portfolio_media_signing_failed", 500);
      }
      signedUrls.set(result.path, result.signedUrl);
    }
    if ([...paths].some((path) => !signedUrls.has(path))) {
      throw new PortfolioSigningError("portfolio_media_signing_failed", 500);
    }
  }

  return visibleItems.map(({ item, mediaPath, thumbnailPath }) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    media_type: item.media_type,
    media_url:
      item.media_type === "link" ? null : mediaPath ? (signedUrls.get(mediaPath) ?? null) : null,
    thumbnail_url: thumbnailPath ? (signedUrls.get(thumbnailPath) ?? null) : null,
    external_url: item.external_url,
    is_featured: item.is_featured,
    position: item.position,
    created_at: item.created_at,
    category: item.category,
  }));
}

export async function handlePortfolioSigningRequest(
  request: Request,
  authMode: string,
  dependencies: PortfolioSigningDependencies,
): Promise<Response> {
  if (authMode !== "user" && authMode !== "publishable") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (request.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const username = parseUsername(input);
  if (!username) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const items = await resolvePublicPortfolio(username, dependencies);
    return Response.json({ items });
  } catch (error) {
    if (error instanceof PortfolioSigningError) {
      return Response.json({ error: error.code }, { status: error.status });
    }
    throw error;
  }
}
