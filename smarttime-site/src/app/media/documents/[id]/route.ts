import { getDb } from "@/server/db/client";
import { getAuth } from "@/server/auth/session";
import { documentFor } from "@/server/supplier/service";
import { storage } from "@/server/lib/files";
import { AccessDenied } from "@/server/auth/rbac";
import { audit } from "@/server/auth/service";

/** Verification documents: only the supplier's own managers and supplier reviewers. Every download is audited. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const auth = await getAuth();
  if (!auth || auth.mfaPending) return new Response("Sign in required", { status: 401 });
  const db = await getDb();
  let doc;
  try { doc = await documentFor(db, { userId: auth.user.id, grants: auth.grants }, id); }
  catch (e) { if (e instanceof AccessDenied) return new Response("Forbidden", { status: 403 }); throw e; }
  const data = doc && (await storage.get(doc.storageKey));
  if (!doc || !data) return new Response("Not found", { status: 404 });
  await audit(db, { ip: req.headers.get("x-forwarded-for")?.split(",")[0] ?? null, userAgent: req.headers.get("user-agent") }, "supplier.document_viewed", { actor: auth.user.id, targetType: "organization", targetId: doc.organizationId, metadata: { documentId: id } });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": doc.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${doc.fileName.replace(/"/g, "")}"`,
    },
  });
}
