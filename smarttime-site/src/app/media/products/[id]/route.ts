import { getDb } from "@/server/db/client";
import { getAuth } from "@/server/auth/session";
import { imageFor } from "@/server/catalog/service";
import { storage } from "@/server/lib/files";

/** Product photos: public once the product is approved; before that only the supplier and reviewers. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const auth = await getAuth();
  const img = await imageFor(await getDb(), auth && !auth.mfaPending ? { userId: auth.user.id, grants: auth.grants } : null, id);
  const data = img && (await storage.get(img.storageKey));
  if (!img || !data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": img.contentType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
