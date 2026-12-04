import Link from "next/link";
import { supplierContext } from "@/server/auth/current";
import { listOrgProducts } from "@/server/catalog/service";
import { formatLkr } from "@/server/lib/money";
import { Empty, fmtDate, PageHead, Status, Tabs } from "@/components/admin/ui";

export const metadata = { title: "Products" };
const FILTERS = [["all", "All"], ["draft", "Drafts"], ["pending_review", "In review"], ["approved", "Approved"], ["rejected", "Need changes"]] as const;

export default async function SupplierProducts({ searchParams }: { searchParams: Promise<{ status?: string; archived?: string }> }) {
  const { status = "all", archived } = await searchParams;
  const { actor, org, db } = await supplierContext();
  const all = await listOrgProducts(db, actor, org.id);
  const rows = status === "all" ? all : all.filter((p) => p.status === status);
  return (
    <>
      <PageHead kicker="Supplier" title="Products" lead="Your catalogue. Resellers see a product only after Smarttime approves it."
        actions={<><Link className="p-btn p-btn--line" href="/supplier/products/import">Import CSV</Link><Link className="p-btn" href="/supplier/products/new">Add product</Link></>} />
      {archived && <p className="s-ok" role="status" style={{ marginBottom: "1rem" }}>Product archived.</p>}
      <Tabs current={status} items={FILTERS.map(([k, l]) => ({ key: k, label: `${l} (${k === "all" ? all.length : all.filter((p) => p.status === k).length})`, href: k === "all" ? "/supplier/products" : `/supplier/products?status=${k}` }))} />
      {rows.length === 0 ? <Empty>No products here yet. <Link href="/supplier/products/new" style={{ textDecoration: "underline" }}>Add one</Link> or import a CSV file.</Empty> : (
        <div className="p-scroll">
          <table className="p-table">
            <thead><tr><th /><th>Product</th><th>Status</th><th className="num">Variants</th><th className="num">From</th><th>Updated</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{p.coverImageId ? <img className="p-thumb" src={`/media/products/${p.coverImageId}`} alt="" width={44} height={44} /> : <span className="p-thumb" />}</td>
                  <td><Link href={`/supplier/products/${p.id}`}>{p.name}</Link></td>
                  <td><Status value={p.status} /></td>
                  <td className="num">{p.variantCount}</td>
                  <td className="num mono">{p.minCost === null ? "—" : formatLkr(p.minCost)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(p.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
