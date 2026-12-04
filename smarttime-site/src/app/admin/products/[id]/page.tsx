import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { categories } from "@/server/db/schema";
import { getProduct } from "@/server/catalog/service";
import { reviewProductAction } from "@/server/catalog/actions";
import { formatLkr } from "@/server/lib/money";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { fmtDateTime, PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Review product" };

export default async function ReviewProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const auth = await requirePermission("products.review", "/admin/products");
  const db = await getDb();
  const data = await getProduct(db, actorOf(auth), id);
  if (!data) notFound();
  const { product: p, variants, images, org, history } = data;
  const [cat] = p.categoryId ? await db.select({ name: categories.name }).from(categories).where(eq(categories.id, p.categoryId)) : [];
  return (
    <>
      <PageHead kicker="Product review" title={p.name} lead={<><Status value={p.status} /> · {org.name} <Status value={org.status} /></>}
        actions={<Link className="p-btn p-btn--line" href="/admin/products">Queue</Link>} />
      <div className="p-grid">
        <div>
          <section className="p-card"><h2>Photos ({images.length})</h2>
            <ul className="p-photos" style={{ listStyle: "none", padding: 0 }}>
              {images.map((img, i) => <li key={img.id} className="p-photo"><a href={`/media/products/${img.id}`} target="_blank" rel="noopener"><img src={`/media/products/${img.id}`} alt={`Photo ${i + 1}`} width={img.width} height={img.height} loading="lazy" /></a><div className="p-photo__bar mono">{img.width}×{img.height}</div></li>)}
            </ul>
          </section>
          <section className="p-card"><h2>Details</h2>
            <dl className="p-dl">
              <dt>Category</dt><dd>{cat?.name ?? "—"}</dd>
              <dt>Brand</dt><dd>{p.brand ?? "—"}</dd>
              <dt>Description</dt><dd style={{ whiteSpace: "pre-wrap" }}>{p.description || "—"}</dd>
            </dl>
          </section>
          <section className="p-card"><h2>Variants</h2>
            <div className="p-scroll"><table className="p-table">
              <thead><tr><th>SKU</th><th>Option</th><th className="num">Supplier price</th><th className="num">Weight</th><th>Active</th></tr></thead>
              <tbody>{variants.map((v) => <tr key={v.id}><td className="mono">{v.sku}</td><td>{v.optionLabel || "—"}</td><td className="num mono">{formatLkr(v.costCents)}</td><td className="num">{v.weightGrams ? `${v.weightGrams} g` : "—"}</td><td>{v.active ? "Yes" : "No"}</td></tr>)}</tbody>
            </table></div>
          </section>
        </div>
        <aside>
          <section className="p-card"><h2>Decision</h2>
            {p.status !== "pending_review" ? <p style={{ fontSize: ".9rem" }}>Not waiting for review.{p.reviewedAt && <> Last decision {fmtDateTime(p.reviewedAt)}.</>}{p.reviewNote && <><br />Note: {p.reviewNote}</>}</p> : (
              <>
                <ActionForm action={reviewProductAction} success="Approved.">
                  <input type="hidden" name="productId" value={p.id} /><input type="hidden" name="decision" value="approve" />
                  <div><button className="p-btn" type="submit">Approve</button></div>
                </ActionForm>
                <hr style={{ border: 0, borderTop: "1px solid var(--rule)", margin: "1rem 0" }} />
                <ActionForm action={reviewProductAction} success="Sent back to the supplier.">
                  <input type="hidden" name="productId" value={p.id} /><input type="hidden" name="decision" value="reject" />
                  <div className="s-field"><label htmlFor="rv-note">What needs to change (the supplier sees this)</label><textarea id="rv-note" name="note" rows={3} maxLength={1000} /><FieldError name="note" /></div>
                  <div><button className="p-btn p-btn--bad" type="submit">Request changes</button></div>
                </ActionForm>
              </>
            )}
          </section>
          <section className="p-card"><h2>Price history</h2>
            <ul style={{ listStyle: "none", padding: 0, fontSize: ".85rem", display: "grid", gap: ".4rem" }}>
              {history.map((h) => <li key={h.id}><span className="mono">{h.sku}</span>: {h.oldCents !== null ? `${formatLkr(h.oldCents)} → ` : ""}{formatLkr(h.newCents)} <span style={{ color: "var(--muted)" }}>· {fmtDateTime(h.createdAt)}</span></li>)}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
