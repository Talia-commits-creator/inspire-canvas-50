import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { OrganizationListItem, PublicOrganization } from "@/lib/organization";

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
      owner_id?: string;
    };
    const { logo_path: _ignoredLogoPath, owner_id: _ignoredOwnerId, ...rest } = org;
    const { publicOrganizationLogos } = await import("@/lib/public-media.server");
    const logos = await publicOrganizationLogos([rest.id]);
    return { ...rest, logo_url: logos.get(rest.id) ?? null } as PublicOrganization;
  });

export const listPublicOrganizations = createServerFn({ method: "GET" }).handler(
  async (): Promise<OrganizationListItem[]> => {
    const { data, error } = await publicClient().rpc("list_public_organizations", { _limit: 24 });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as unknown as (OrganizationListItem & {
      logo_path?: string | null;
      owner_id?: string;
    })[];
    if (rows.length === 0) return [];

    const { publicOrganizationLogos } = await import("@/lib/public-media.server");
    const logos = await publicOrganizationLogos(rows.map((organization) => organization.id));
    return rows.map(({ logo_path: _ignoredLogoPath, owner_id: _ignoredOwnerId, ...organization }) => ({
      ...organization,
      logo_url: logos.get(organization.id) ?? null,
    }));
  },
);
