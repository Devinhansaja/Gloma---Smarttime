import { count, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { auditLogs, organizations, shops, users } from "@/server/db/schema";
import { requirePermission } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/rbac";

export const metadata = { title: "Overview" };
const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

export default async function AdminHome() {
  const auth = await requirePermission("admin.access", "/admin");
  const db = await getDb();
  const [[u], [s], [pending], [orgs]] = await Promise.all([
    db.select({ n: count() }).from(users),
    db.select({ n: count() }).from(shops),
    db.select({ n: count() }).from(shops).where(eq(shops.status, "pending_approval")),
    db.select({ n: count() }).from(organizations),
  ]);
  const canAudit = hasPermission(auth.grants, "audit.read");
  const log = canAudit ? await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(25) : [];
  return (
    <>
      <p className="s-label">Platform</p>
      <h1 style={{ fontSize: "clamp(1.8rem,4vw,2.6rem)", fontWeight: 600, letterSpacing: "-.03em" }}>Admin overview</h1>
      <p style={{ color: "var(--muted)", marginTop: ".4rem" }}>Live counts from the platform database. Review queues and management screens are being built next.</p>
      <div className="p-stats">
        <div className="p-stat"><span>Accounts</span><b>{u.n}</b></div>
        <div className="p-stat"><span>Seller shops</span><b>{s.n}</b></div>
        <div className="p-stat"><span>Shops awaiting approval</span><b>{pending.n}</b></div>
        <div className="p-stat"><span>Supplier organisations</span><b>{orgs.n}</b></div>
      </div>
      {canAudit && (
        <section aria-labelledby="audit-h">
          <h2 id="audit-h" style={{ fontSize: "1.2rem", fontWeight: 600, margin: "1rem 0 .8rem" }}>Recent security events</h2>
          <div className="p-scroll">
            <table className="p-table">
              <thead><tr><th>When (Colombo)</th><th>Event</th><th>Target</th><th>IP</th></tr></thead>
              <tbody>
                {log.map((l) => (
                  <tr key={l.id}>
                    <td className="mono" style={{ whiteSpace: "nowrap" }}>{fmt.format(l.createdAt)}</td>
                    <td>{l.action}</td>
                    <td className="mono">{l.targetType ? `${l.targetType}:${l.targetId?.slice(0, 8)}` : "—"}</td>
                    <td className="mono">{l.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
