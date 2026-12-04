import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { staffCan } from "@/server/auth/rbac";
import { adminCatalogue, LOW_STOCK, type StockFilter } from "@/server/warehouse/service";
import { smarttimeStockAction } from "@/server/admin/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Catalogue" };

const money = (c: number | null) => (c === null ? "not set" : `Rs ${(c / 100).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const STOCK: { key: StockFilter; label: string }[] = [
  { key: "all", label: "Any stock" }, { key: "in", label: "In stock" }, { key: "low", label: `Low stock (${LOW_STOCK} or less)` },
  { key: "out", label: "Out of stock" }, { key: "smarttime", label: "In Smarttime warehouse" },
];

/** Every product on sale, as resellers see it, with the supplier's price to Smarttime and Smarttime's price to resellers. */
export default async function AdminCatalogue({ searchParams }: { searchParams: Promise<{ supplier?: string; stock?: string; q?: string }> }) {
  const sp = await searchParams;
  const auth = await requirePermission("products.review", "/admin/catalogue");
  const actor = actorOf(auth);
  const db = await getDb();
  const stock = STOCK.find((s) => s.key === sp.stock)?.key ?? "all";
  const supplierId = sp.supplier && /^[0-9a-f-]{36}$/.test(sp.supplier) ? sp.supplier : undefined;
  const { items, suppliers } = await adminCatalogue(db, actor, { supplierId, stock, q: sp.q });
  const canStock = staffCan(actor.grants, "orders.support");
  return (
    <>
      <PageHead kicker="Admin" title="Catalogue" lead="Every product on sale, as resellers see it. Supplier price: what the supplier charges Smarttime. Company price: what Smarttime charges resellers. Add goods that reach Smarttime's own warehouse here, so orders can ship from it." />
      <form className="lp-tools ac-filters" method="get" role="search" aria-label="Filter products">
        <label className="sr-only" htmlFor="ac-q">Search</label>
        <input id="ac-q" type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search name, brand, category" />
        <label className="sr-only" htmlFor="ac-sup">Supplier</label>
        <select id="ac-sup" name="supplier" defaultValue={supplierId ?? ""}>
          <option value="">All suppliers</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="sr-only" htmlFor="ac-stock">Stock</label>
        <select id="ac-stock" name="stock" defaultValue={stock}>{STOCK.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
        <button className="p-btn" type="submit">Apply</button>
        {(sp.q || supplierId || stock !== "all") && <Link className="p-btn p-btn--line" href="/admin/catalogue">Clear</Link>}
      </form>
      <p className="o-sub" style={{ margin: ".6rem 0 0" }}>{items.length} product{items.length === 1 ? "" : "s"}</p>
      {items.length === 0 ? <Empty>No products match. Try another supplier or stock filter.</Empty> : (
        <ul className="lp-grid">
          {items.map((p) => {
            const cover = p.images[0];
            const v = p.variants.reduce((a, x) => ((x.smartCents ?? Infinity) < (a.smartCents ?? Infinity) ? x : a), p.variants[0]);
            const many = p.variants.length > 1;
            const margin = v.smartCents !== null ? v.smartCents - v.costCents : null;
            return (
              <li key={p.id} className="lp-card">
                <p className="lp-card__origin">{p.supplierName}</p>
                <h3 className="lp-card__name"><Link href={`/admin/products/${p.id}`} style={{ color: "inherit", textDecoration: "none" }}>{p.name}</Link></h3>
                <div className="lp-card__img">
                  {cover ? <img src={`/media/products/${cover.id}-sm.webp`} alt={p.name} width={cover.width} height={cover.height} loading="lazy" /> : <span className="p-thumb" />}
                  {p.totalStock <= 0 ? <span className="lp-card__tag" style={{ background: "#8a8a8a" }}>Out of stock</span>
                    : p.totalStock <= LOW_STOCK ? <span className="lp-card__tag" style={{ background: "#d97706" }}>Low stock</span> : null}
                </div>
                <dl className="lp-card__facts">
                  <div><dt>Retail price:</dt><dd>{many && "from "}{money(v.recommendedCents)}</dd></div>
                  <div><dt>Supplier stock:</dt><dd>{p.supplierStock}</dd></div>
                  <div><dt>Smarttime warehouse:</dt><dd>{p.smarttimeStock}</dd></div>
                  {margin !== null && <div><dt>Smarttime margin:</dt><dd>{money(margin)}</dd></div>}
                </dl>
                <div className="lp-card__pills">
                  <span className="lp-pill ac-pill--supplier">Supplier price: {money(v.costCents)}</span>
                  <span className="lp-pill lp-pill--smart">Company price: {money(v.smartCents)}</span>
                </div>
                {many && <p className="o-sub" style={{ margin: ".5rem 0 0" }}>{p.variants.length} options; prices shown for the cheapest.</p>}
                <div className="o-acts" style={{ marginTop: ".7rem" }}>
                  <Link className="p-btn p-btn--line p-btn--sm" href={`/admin/products/${p.id}`}>Prices &amp; details</Link>
                </div>
                {canStock && (
                  <details className="ac-stock">
                    <summary>Smarttime warehouse stock</summary>
                    <ActionForm action={smarttimeStockAction} className="ac-stock__form">
                      {many ? (
                        <><label htmlFor={`v-${p.id}`}>Option</label>
                          <select id={`v-${p.id}`} name="variantId">{p.variants.map((x) => <option key={x.id} value={x.id}>{x.optionLabel || x.sku} (have {x.smarttimeOnHand})</option>)}</select></>
                      ) : <input type="hidden" name="variantId" value={v.id} />}
                      <div className="ac-stock__row">
                        <select name="dir" aria-label="Add or take off" defaultValue="in"><option value="in">Goods in (+)</option><option value="out">Take off (−)</option></select>
                        <input name="qty" inputMode="numeric" placeholder="Qty" aria-label="Quantity" style={{ width: "5rem" }} />
                        <button className="p-btn p-btn--sm" type="submit">Save</button>
                      </div>
                      <FieldError name="qty" />
                      <input name="note" maxLength={200} placeholder="Note (needed when taking off)" aria-label="Note" />
                      <FieldError name="note" />
                    </ActionForm>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
