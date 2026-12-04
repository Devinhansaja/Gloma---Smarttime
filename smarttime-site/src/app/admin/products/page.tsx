import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { reviewQueue } from "@/server/catalog/service";
import { Empty, fmtDateTime, PageHead, Status, Tabs } from "@/components/admin/ui";

export const metadata = { title: "Product review" };
const FILTERS = [["pending_review", "To review"], ["approved", "Approved"], ["rejected", "Changes requested"]] as const;

export default async function ProductQueue({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const status = (FILTERS.find(([k]) => k === sp.status)?.[0] ?? "pending_review") as "pending_review";
  const auth = await requirePermission("products.review", "/admin/products");
  const rows = await reviewQueue(await getDb(), actorOf(auth), status);
  return (
    <>
      <PageHead kicker="Admin" title="Product review" lead="Oldest submissions first. Approving a product needs its company price; it is then listed on smarttime.lk and available to resellers." />
      <Tabs current={status} items={FILTERS.map(([k, l]) => ({ key: k, label: l, href: `/admin/products?status=${k}` }))} />
      {rows.length === 0 ? <Empty>Nothing here.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>Product</th><th>Supplier</th><th>Status</th><th>{status === "pending_review" ? "Submitted" : "Updated"}</th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}><td><Link href={`/admin/products/${p.id}`}>{p.name}</Link></td><td>{p.supplier}</td><td><Status value={p.status} /></td><td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(status === "pending_review" ? p.submittedAt : p.updatedAt)}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
