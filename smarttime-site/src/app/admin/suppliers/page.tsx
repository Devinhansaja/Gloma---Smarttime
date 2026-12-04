import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { listSuppliers } from "@/server/supplier/service";
import { Empty, fmtDate, PageHead, Status, Tabs } from "@/components/admin/ui";

export const metadata = { title: "Suppliers" };
const FILTERS = [["", "All"], ["under_review", "To review"], ["pending_verification", "New, no documents"], ["approved", "Approved"], ["rejected", "Rejected"], ["suspended", "Suspended"]] as const;

export default async function Suppliers({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const auth = await requirePermission("suppliers.review", "/admin/suppliers");
  const rows = await listSuppliers(await getDb(), actorOf(auth), FILTERS.some(([k]) => k === status) ? status || undefined : undefined);
  return (
    <>
      <PageHead kicker="Admin" title="Suppliers" lead="Applications waiting for review are listed first." />
      <Tabs current={status} items={FILTERS.map(([k, l]) => ({ key: k, label: l, href: k ? `/admin/suppliers?status=${k}` : "/admin/suppliers" }))} />
      {rows.length === 0 ? <Empty>No suppliers here.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>Supplier</th><th>Status</th><th>District</th><th>Contact</th><th>Updated</th></tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}><td><Link href={`/admin/suppliers/${o.id}`}>{o.name}</Link></td><td><Status value={o.status} /></td><td>{o.district ?? "—"}</td><td>{o.contactEmail}</td><td style={{ whiteSpace: "nowrap" }}>{fmtDate(o.updatedAt)}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
