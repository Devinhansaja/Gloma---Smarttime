import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { products, supplierDocuments, warehouses } from "@/server/db/schema";
import { supplierContext } from "@/server/auth/current";
import { PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Overview" };

export default async function SupplierHome() {
  const { org, db } = await supplierContext();
  const [counts, [docs], [whs]] = await Promise.all([
    db.select({ status: products.status, n: sql<number>`count(*)::int` }).from(products).where(eq(products.organizationId, org.id)).groupBy(products.status),
    db.select({ n: sql<number>`count(*)::int` }).from(supplierDocuments).where(and(eq(supplierDocuments.organizationId, org.id), eq(supplierDocuments.kind, "business_registration"))),
    db.select({ n: sql<number>`count(*)::int` }).from(warehouses).where(eq(warehouses.organizationId, org.id)),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r.status, r.n]));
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
        <div className="p-stat"><span>Drafts</span><b>{c.draft ?? 0}</b></div>
        <div className="p-stat"><span>In review</span><b>{c.pending_review ?? 0}</b></div>
        <div className="p-stat"><span>Approved</span><b>{c.approved ?? 0}</b></div>
        <div className="p-stat"><span>Need changes</span><b>{c.rejected ?? 0}</b></div>
      </div>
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
      <p style={{ color: "var(--muted)", fontSize: ".88rem", marginTop: "1rem" }}>Orders to pack and payments arrive in the next phases of the platform.</p>
    </>
  );
}
