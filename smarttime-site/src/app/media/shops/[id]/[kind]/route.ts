import { getDb } from "@/server/db/client";
import { getAuth } from "@/server/auth/session";
import { shopImageFor } from "@/server/marketplace/shop";
import { storage } from "@/server/lib/files";

/** Shop logo or cover: public once the shop is approved; before that only its seller. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || (kind !== "logo" && kind !== "cover")) return new Response("Not found", { status: 404 });
  const auth = await getAuth();
  const img = await shopImageFor(await getDb(), auth && !auth.mfaPending ? { userId: auth.user.id, grants: auth.grants } : null, id, kind);
  const data = img && (await storage.get(img.key));
  if (!img || !data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": img.public ? "public, max-age=3600" : "private, max-age=60", "X-Content-Type-Options": "nosniff" },
  });
}
