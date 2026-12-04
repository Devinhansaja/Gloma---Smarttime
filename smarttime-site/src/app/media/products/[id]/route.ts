import { getDb } from "@/server/db/client";
import { getAuth } from "@/server/auth/session";
import { imageFor } from "@/server/catalog/service";
import { derivative, storage } from "@/server/lib/files";

/**
 * Product photos: public once the product is approved; before that only the supplier and reviewers.
 *   /media/products/{id}          the stored photo (up to 2400 px)
 *   /media/products/{id}.webp     1200 px wide copy
 *   /media/products/{id}-sm.webp  600 px wide copy
 * Add ?download=1 to save the full photo as a file (sellers sharing approved photos).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = /^([0-9a-f-]{36})(-sm)?(\.webp)?$/.exec((await params).id);
  if (!m) return new Response("Not found", { status: 404 });
  const [, id, sm, ext] = m;
  const auth = await getAuth();
  const img = await imageFor(await getDb(), auth && !auth.mfaPending ? { userId: auth.user.id, grants: auth.grants } : null, id);
  if (!img) return new Response("Not found", { status: 404 });
  const width = sm ? 600 : ext ? 1200 : null;
  const data = width ? await derivative(img.storageKey, width) : await storage.get(img.storageKey);
  if (!data) return new Response("Not found", { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      // Approved photos never change under the same id (new photos get new ids), so they can be cached for long.
      "Cache-Control": img.isPublic ? "public, max-age=86400, stale-while-revalidate=604800" : "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      ...(download ? { "Content-Disposition": `attachment; filename="smarttime-${id.slice(0, 8)}.webp"` } : {}),
    },
  });
}
