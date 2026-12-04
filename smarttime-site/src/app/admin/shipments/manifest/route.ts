import { getAuth, requestCtx } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { AccessDenied, staffCan } from "@/server/auth/rbac";
import { getDb } from "@/server/db/client";
import { manifestCsv } from "@/server/logistics/service";

/** Smarttime staff: every supplier's parcels booked with one courier and waiting for pickup, as CSV. Holds customer details. */
export async function GET(req: Request) {
  const auth = await getAuth();
  if (!auth || auth.mfaPending || !staffCan(auth.grants, "orders.support")) return new Response("Sign in required", { status: 401 });
  const provider = new URL(req.url).searchParams.get("provider") ?? "";
  try {
    const m = await manifestCsv(await getDb(), actorOf(auth), provider, null, await requestCtx());
    return new Response(m.csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${m.filename}"`, "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AccessDenied) return new Response("Not found", { status: 404 });
    throw e;
  }
}
