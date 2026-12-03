import { inArray } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { organizations } from "@/server/db/schema";
import { requirePermission } from "@/server/auth/session";

export const metadata = { title: "Overview" };
const STATUS: Record<string, string> = {
  pending_verification: "Waiting for documents", under_review: "Under review by Smarttime", approved: "Approved",
  rejected: "Not approved", suspended: "Suspended",
};

export default async function SupplierHome() {
  const auth = await requirePermission("supplier.access", "/supplier");
  // Only the organisations this user belongs to (tenant isolation).
  const ids = auth.grants.map((g) => g.organizationId).filter((x): x is string => !!x);
  const orgs = ids.length ? await (await getDb()).select().from(organizations).where(inArray(organizations.id, ids)) : [];
  return (
    <>
      <p className="s-label">Supplier</p>
      <h1 style={{ fontSize: "clamp(1.8rem,4vw,2.6rem)", fontWeight: 600, letterSpacing: "-.03em" }}>{orgs[0]?.name ?? "Your organisation"}</h1>
      {orgs.map((o) => (
        <div key={o.id} className="p-stats">
          <div className="p-stat"><span>Verification</span><b style={{ fontSize: "1.2rem" }}>{STATUS[o.status]}</b></div>
          <div className="p-stat"><span>District</span><b style={{ fontSize: "1.2rem" }}>{o.district ?? "—"}</b></div>
        </div>
      ))}
      <div className="s-note"><span>Product, inventory, order and payment screens for suppliers are the next part being built. Your sign-in and access are already live.</span></div>
    </>
  );
}
