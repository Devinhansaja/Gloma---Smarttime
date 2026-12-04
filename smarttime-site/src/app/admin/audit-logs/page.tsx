import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { auditPage } from "@/server/admin/service";
import { Empty, fmtDateTime, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Audit log" };

export default async function AuditLog({ searchParams }: { searchParams: Promise<{ action?: string; before?: string }> }) {
  const sp = await searchParams;
  const action = (sp.action ?? "").replace(/[^a-z._]/g, "").slice(0, 60);
  const before = Number(sp.before) || undefined;
  const auth = await requirePermission("audit.read", "/admin/audit-logs");
  const { rows, next } = await auditPage(await getDb(), actorOf(auth), { action: action || undefined, before, limit: 50 });
  return (
    <>
      <PageHead kicker="Admin" title="Audit log" lead="Append-only record of security and business events. Entries cannot be edited or deleted." />
      <form className="p-search" role="search"><input name="action" defaultValue={action} placeholder="Filter by event, e.g. supplier. or auth.signin" aria-label="Filter events" /><button className="p-btn p-btn--line" type="submit">Filter</button></form>
      {rows.length === 0 ? <Empty>No events.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>When (Colombo)</th><th>Event</th><th>By</th><th>Target</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>{rows.map(({ log, actor }) => (
            <tr key={log.id}>
              <td className="mono" style={{ whiteSpace: "nowrap" }}>{fmtDateTime(log.createdAt)}</td>
              <td className="mono">{log.action}</td>
              <td>{actor ?? "—"}</td>
              <td className="mono">{log.targetType ? `${log.targetType}:${log.targetId?.slice(0, 8)}` : "—"}</td>
              <td className="mono" style={{ fontSize: ".75rem", maxWidth: "22rem", overflowWrap: "anywhere" }}>{log.metadata ? JSON.stringify(log.metadata) : ""}</td>
              <td className="mono">{log.ip ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <div className="p-inline" style={{ marginTop: "1rem" }}>
        {before && <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/audit-logs${action ? `?action=${action}` : ""}`}>Newest</Link>}
        {next && <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/audit-logs?${new URLSearchParams({ ...(action ? { action } : {}), before: String(next) })}`}>Older →</Link>}
      </div>
    </>
  );
}
