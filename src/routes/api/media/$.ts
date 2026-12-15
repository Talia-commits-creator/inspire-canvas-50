import { createFileRoute } from "@tanstack/react-router";
import { parsePublicMediaPath } from "@/lib/media-urls";

export const Route = createFileRoute("/api/media/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const target = parsePublicMediaPath(params._splat ?? "");
        if (!target) {
          return new Response(null, {
            status: 404,
            headers: { "Cache-Control": "no-store, private, max-age=0" },
          });
        }

        try {
          const { deliverPublicMedia } = await import("@/lib/media-delivery.server");
          return await deliverPublicMedia(target, request.headers.get("range"));
        } catch {
          return new Response(null, {
            status: 500,
            headers: { "Cache-Control": "no-store, private, max-age=0" },
          });
        }
      },
    },
  },
});
