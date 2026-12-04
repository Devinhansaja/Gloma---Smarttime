import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { products, supplierDocuments, warehouses } from "@/server/db/schema";
import { supplierContext } from "@/server/auth/current";
import { Empty, fmtDateTime, PageHead, Status } from "@/components/admin/ui";
import { supplierDashboard } from "@/server/supplier/dashboard";
import { formatLkr } from "@/server/lib/money";

export const metadata = { title: "Overview" };

export default async function SupplierHome() {
  const { org, db } = await supplierContext();
  const [dash, recent, [docs], [whs]] = await Promise.all([
    supplierDashboard(db, org.id),
    db.select({ id: products.id, name: products.name, status: products.status, createdAt: products.createdAt }).from(products)
      .where(eq(products.organizationId, org.id)).orderBy(desc(products.createdAt)).limit(8),
    db.select({ n: sql<number>`count(*)::int` }).from(supplierDocuments).where(and(eq(supplierDocuments.organizationId, org.id), eq(supplierDocuments.kind, "business_registration"))),
    db.select({ n: sql<number>`count(*)::int` }).from(warehouses).where(eq(warehouses.organizationId, org.id)),
  ]);
  const c = dash.counts;
  const t = dash.totals;
  const submitted = ["under_review", "approved", "suspended"].includes(org.status);
  const steps = [
    { done: docs.n > 0, label: "Upload your business registration certificate", href: "/supplier/verification" },
    { done: submitted, label: "Submit your application for review", href: "/supplier/verification" },
    { done: org.status === "approved", label: "Smarttime approves your account", href: "/supplier/verification" },
    { done: whs.n > 0, label: "Add a warehouse (where you keep stock)", href: "/supplier/inventory" },
    { done: (c.draft ?? 0) + (c.pending_review ?? 0) + (c.approved ?? 0) > 0, label: "Add your first product", href: "/supplier/products/new" },
    { done: (c.approved ?? 0) > 0, label: "Get a product approved", href: "/supplier/products" },
  ];
  return (
    <>
      <PageHead kicker="Supplier" title={org.name} lead={<>Account status: <Status value={org.status} /></>}
        actions={<Link className="p-btn" href="/supplier/products/new">Add product</Link>} />
      {org.status === "rejected" && org.statusReason && (
        <div className="s-note" style={{ marginBottom: "1rem", background: "var(--bad-bg)", color: "var(--bad)" }}><span><b>Changes needed:</b> {org.statusReason} <Link href="/supplier/verification" style={{ textDecoration: "underline" }}>Update and resubmit</Link></span></div>
      )}
      {org.status === "suspended" && <div className="s-note" style={{ marginBottom: "1rem" }}><span><b>Account suspended.</b> {org.statusReason}</span></div>}
      <div className="p-stats">
        <div className="p-stat"><span>Products added</span><b>{(c.draft ?? 0) + (c.pending_review ?? 0) + (c.approved ?? 0) + (c.rejected ?? 0)}</b></div>
        <div className="p-stat"><span>Approved</span><b>{c.approved ?? 0}</b></div>
        <div className="p-stat"><span>Units sold</span><b>{t.soldUnits}</b></div>
        <div className="p-stat"><span>Your earnings</span><b className="mono">{formatLkr(t.soldCents)}</b></div>
        <div className="p-stat"><span>On the way</span><b className="mono">{formatLkr(t.goingCents)}</b></div>
      </div>
      <section className="p-card" aria-labelledby="sales-h">
        <h2 id="sales-h">Sales by product</h2>
        {dash.rows.length === 0 ? <Empty>No orders yet. When a customer orders one of your approved products, it shows here.</Empty> : (
          <div className="p-scroll"><table className="p-table">
            <thead><tr><th>Product</th><th className="num">Sold</th><th className="num">Your earnings</th><th className="num">On the way</th><th>Last order</th></tr></thead>
            <tbody>{dash.rows.map((r) => (
              <tr key={r.productId}>
                <td><Link href={`/supplier/products/${r.productId}`}>{r.name}</Link></td>
                <td className="num mono">{r.soldUnits}</td>
                <td className="num mono">{formatLkr(r.soldCents)}</td>
                <td className="num mono">{r.goingUnits ? <>{r.goingUnits} · {formatLkr(r.goingCents)}</> : "—"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.lastAt)}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr><th>Total</th><th className="num mono">{t.soldUnits}</th><th className="num mono">{formatLkr(t.soldCents)}</th><th className="num mono">{t.goingUnits ? <>{t.goingUnits} · {formatLkr(t.goingCents)}</> : "—"}</th><th /></tr></tfoot>
          </table></div>
        )}
        <p className="lp-foot">Sold = delivered to the customer. Your earnings = your price × units sold: what Smarttime pays you. Your own profit is that minus your costs. On the way = orders not delivered yet.</p>
      </section>
      <section className="p-card" aria-labelledby="added-h">
        <h2 id="added-h">Products you added</h2>
        {recent.length === 0 ? <Empty>No products yet.</Empty> : (
          <div className="p-scroll"><table className="p-table">
            <thead><tr><th>Product</th><th>Status</th><th>Added</th></tr></thead>
            <tbody>{recent.map((p) => <tr key={p.id}><td><Link href={`/supplier/products/${p.id}`}>{p.name}</Link></td><td><Status value={p.status} /></td><td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(p.createdAt)}</td></tr>)}</tbody>
          </table></div>
        )}
        <Link href="/supplier/products" style={{ textDecoration: "underline", fontSize: ".88rem" }}>All products</Link>
      </section>
      <section className="p-card" aria-labelledby="steps-h">
        <h2 id="steps-h">Getting started</h2>
        <ol style={{ display: "grid", gap: ".7rem", listStyle: "none", padding: 0 }}>
          {steps.map((s, i) => (
            <li key={s.label} className="p-check" data-done={s.done}>
              <b aria-hidden="true">{s.done ? "✓" : i + 1}</b>
              <span>{s.done ? s.label : <Link href={s.href} style={{ textDecoration: "underline" }}>{s.label}</Link>}<span className="sr-only">{s.done ? " (done)" : " (to do)"}</span></span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
