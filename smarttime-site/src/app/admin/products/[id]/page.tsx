import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { categories } from "@/server/db/schema";
import { getProduct } from "@/server/catalog/service";
import { reviewProductAction, setProductPricesAction } from "@/server/catalog/actions";
import { formatLkr } from "@/server/lib/money";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import ProductPreview from "@/components/admin/ProductPreview";
import { fmtDateTime, PageHead, Status } from "@/components/admin/ui";

export const metadata = { title: "Review product" };

const rupees = (c: number | null) => (c == null ? "" : String(c / 100));

/** One row per active variant: supplier price (read-only), company price (required) and retail price on smarttime.lk. */
function PriceFields({ variants }: { variants: { id: string; sku: string; optionLabel: string; costCents: number; recommendedCents: number | null; minPriceCents: number | null; smartCents: number | null; originalCents: number | null }[] }) {
  return (
    <div className="p-scroll" style={{ border: 0 }}>
      <table className="p-table">
        <thead><tr><th>Option</th><th className="num">Supplier price</th><th>Company price</th><th>Retail price</th><th>Original price</th></tr></thead>
        <tbody>{variants.map((v) => (
          <tr key={v.id}>
            <td>{v.optionLabel || "Standard"}<span className="o-sub mono">{v.sku}</span></td>
            <td className="num mono">{formatLkr(v.costCents)}{v.minPriceCents != null && <span className="o-sub">lowest allowed {formatLkr(v.minPriceCents)}</span>}</td>
            <td><label className="sr-only" htmlFor={`sm-${v.id}`}>Company price for {v.optionLabel || v.sku} (Rs)</label>
              <input id={`sm-${v.id}`} name={`smart_${v.id}`} inputMode="decimal" required defaultValue={rupees(v.smartCents)} placeholder="Rs" style={{ width: "7.5rem" }} /></td>
            <td><label className="sr-only" htmlFor={`rt-${v.id}`}>Retail price for {v.optionLabel || v.sku} (Rs)</label>
              <input id={`rt-${v.id}`} name={`retail_${v.id}`} inputMode="decimal" defaultValue={rupees(v.recommendedCents)} placeholder="Rs" style={{ width: "7.5rem" }} /></td>
            <td><label className="sr-only" htmlFor={`og-${v.id}`}>Original price for {v.optionLabel || v.sku} (Rs, optional)</label>
              <input id={`og-${v.id}`} name={`original_${v.id}`} inputMode="decimal" defaultValue={rupees(v.originalCents)} placeholder="Optional" style={{ width: "7.5rem" }} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default async function ReviewProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const auth = await requirePermission("products.review", "/admin/products");
  const db = await getDb();
  const data = await getProduct(db, actorOf(auth), id);
  if (!data) notFound();
  const { product: p, variants, images, org, history } = data;
  const [cat] = p.categoryId ? await db.select({ name: categories.name }).from(categories).where(eq(categories.id, p.categoryId)) : [];
  const active = variants.filter((v) => v.active);
  const priceHelp = <p className="lp-foot" style={{ marginTop: ".4rem" }}><b>Company price</b>: what resellers pay Smarttime; at least the supplier price. The difference is Smarttime&apos;s margin. <b>Retail price</b>: what shoppers pay on smarttime.lk; the supplier&apos;s suggestion is filled in. <b>Original price</b> (optional): an earlier, higher price shown struck through next to the retail price; leave it empty if there is none.</p>;
  return (
    <>
      <PageHead kicker="Product review" title={p.name} lead={<><Status value={p.status} /> · {org.name} <Status value={org.status} /></>}
        actions={<Link className="p-btn p-btn--line" href="/admin/products">Queue</Link>} />
      <section className="p-card" aria-labelledby="pv-h" style={{ marginBottom: "1.2rem" }}>
        <h2 id="pv-h">Preview on smarttime.lk</h2>
        <ProductPreview p={p} category={cat?.name ?? null} images={images} variants={variants} />
      </section>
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
              <thead><tr><th>SKU</th><th>Option</th><th className="num">Supplier price</th><th className="num">Company price</th><th className="num">Retail</th><th className="num">Weight</th><th>Active</th></tr></thead>
              <tbody>{variants.map((v) => <tr key={v.id}><td className="mono">{v.sku}</td><td>{v.optionLabel || "—"}</td><td className="num mono">{formatLkr(v.costCents)}</td><td className="num mono">{v.smartCents == null ? "—" : formatLkr(v.smartCents)}</td><td className="num mono">{v.recommendedCents == null ? "—" : formatLkr(v.recommendedCents)}</td><td className="num">{v.weightGrams ? `${v.weightGrams} g` : "—"}</td><td>{v.active ? "Yes" : "No"}</td></tr>)}</tbody>
            </table></div>
          </section>
        </div>
        <aside>
          <section className="p-card"><h2>Decision</h2>
            {p.status !== "pending_review" ? <p style={{ fontSize: ".9rem" }}>Not waiting for review.{p.reviewedAt && <> Last decision {fmtDateTime(p.reviewedAt)}.</>}{p.reviewNote && <><br />Note: {p.reviewNote}</>}</p> : (
              <>
                <ActionForm action={reviewProductAction} success="Approved and listed.">
                  <input type="hidden" name="productId" value={p.id} /><input type="hidden" name="decision" value="approve" />
                  <PriceFields variants={active} />
                  <FieldError name="prices" />
                  {priceHelp}
                  <div><button className="p-btn" type="submit">Approve with these prices</button></div>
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
          {p.status === "approved" && active.length > 0 && (
            <section className="p-card" aria-labelledby="pp-h"><h2 id="pp-h">Prices</h2>
              <ActionForm action={setProductPricesAction} success="Prices saved. New orders use them; placed orders keep theirs.">
                <input type="hidden" name="productId" value={p.id} />
                <PriceFields variants={active} />
                <FieldError name="prices" />
                {priceHelp}
                <div><button className="p-btn" type="submit">Save prices</button></div>
              </ActionForm>
            </section>
          )}
          <section className="p-card"><h2>Supplier price history</h2>
            <ul style={{ listStyle: "none", padding: 0, fontSize: ".85rem", display: "grid", gap: ".4rem" }}>
              {history.map((h) => <li key={h.id}><span className="mono">{h.sku}</span>: {h.oldCents !== null ? `${formatLkr(h.oldCents)} → ` : ""}{formatLkr(h.newCents)} <span style={{ color: "var(--muted)" }}>· {fmtDateTime(h.createdAt)}</span></li>)}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
