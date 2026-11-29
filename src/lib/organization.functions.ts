import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { OrganizationListItem, PublicOrganization } from "@/lib/organization";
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

async function signLogo(
  path: string | null | undefined,
  ownerId: string | null | undefined,
): Promise<string | null> {
  const ownedPath = validateOwnedStoragePath(path, ownerId);
  if (!ownedPath) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage
    .from("organization_logos")
    .createSignedUrl(ownedPath, 60 * 60);
  return data?.signedUrl ?? null;
}

export const getPublicOrganization = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1).max(120) }).parse(data))
  .handler(async ({ data }): Promise<PublicOrganization | null> => {
    const { data: row, error } = await publicClient().rpc("get_public_organization", {
      _slug: data.slug,
    });
    if (error) throw new Error(error.message);
    if (!row) return null;

    const org = row as unknown as PublicOrganization & {
      logo_path?: string | null;
      owner_id?: string | null;
    };
    let logo_url: string | null = null;
    if (org.logo_path) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: ownerRow, error: ownerError } = await supabaseAdmin
        .from("organizations")
        .select("owner_id")
        .eq("id", org.id)
        .eq("visibility", "public")
        .maybeSingle();
      if (ownerError) throw new Error(ownerError.message);
      if (!ownerRow) throw new Error("Could not resolve public organization owner for logo signing.");
      logo_url = await signLogo(org.logo_path, ownerRow.owner_id);
    }
    const { logo_path: _ignoredLogo, owner_id: _ignoredOwner, ...rest } = org;
    return { ...rest, logo_url } as PublicOrganization;
  });

export const listPublicOrganizations = createServerFn({ method: "GET" }).handler(
  async (): Promise<OrganizationListItem[]> => {
    const { data, error } = await publicClient().rpc("list_public_organizations", { _limit: 24 });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as (OrganizationListItem & {
      logo_path?: string | null;
    })[];
    if (rows.length === 0) return [];

    const idsWithLogo = rows.filter((row) => Boolean(row.logo_path)).map((row) => row.id);
    const ownerByOrgId = new Map<string, string>();

    if (idsWithLogo.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: ownerRows, error: ownersError } = await supabaseAdmin
        .from("organizations")
        .select("id, owner_id")
        .in("id", idsWithLogo)
        .eq("visibility", "public");
      if (ownersError) throw new Error(ownersError.message);
      for (const owner of ownerRows ?? []) {
        ownerByOrgId.set(owner.id, owner.owner_id);
      }
    }

    return Promise.all(
      rows.map(async ({ logo_path, ...row }) => {
        const ownerId = ownerByOrgId.get(row.id);
        return {
          ...row,
          logo_url: ownerId ? await signLogo(logo_path, ownerId) : null,
        };
      }),
    );
  },
);
