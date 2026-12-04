import type { Metadata } from "next";
import Link from "next/link";
import { sellerContext } from "@/server/auth/current";
import { discover, myListings, type DiscoverSort, type ListingIssue } from "@/server/marketplace/service";
import { removeListingAction } from "@/server/marketplace/actions";
import { listCategories } from "@/server/catalog/service";
import { site } from "@/config/site";
import ListingDialog, { type DialogProduct } from "@/components/seller/ListingDialog";
import ShareTools from "@/components/seller/ShareTools";
import { ActionForm } from "@/components/admin/ActionForm";
import { rs } from "@/store/item";

export const metadata: Metadata = { title: "Products" };

const SORTS: { id: DiscoverSort; label: string }[] = [
  { id: "new", label: "Newest" }, { id: "profit", label: "Highest margin" }, { id: "price", label: "Lowest Smart Price" }, { id: "stock", label: "Most stock" },
];
const ISSUE: Record<ListingIssue, string> = {
  unavailable: "No longer available from the supplier: hidden from your shop.",
  no_smart_price: "Smarttime hasn't priced this yet: hidden from your shop.",
  price_below_minimum: "Your price is now below the lowest allowed: update it to show this option.",
  missing_price: "An option has no price yet: set it to show that option.",
  out_of_stock: "Out of stock at the supplier.",
};
const r = (cents: number | null) => (cents === null ? "—" : rs(cents / 100));
const thumbOf = (imgs: { id: string }[]) => (imgs[0] ? `/media/products/${imgs[0].id}-sm.webp` : "");
const days = (n: number | null) => (n === null ? null : n === 0 ? "Same day" : `${n} working day${n === 1 ? "" : "s"}`);

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; cat?: string; sort?: string; stock?: string }> }) {
  const sp = await searchParams;
  const { actor, shop, db } = await sellerContext();
  if (!shop) return <div className="d-card"><div className="s-empty"><h2>No shop yet</h2><p>Your account has no shop. Contact Smarttime.</p></div></div>;
  const tab = sp.tab === "discover" || sp.tab === "catalogue" ? "discover" : "mine";
  const sort = SORTS.some((s) => s.id === sp.sort) ? (sp.sort as DiscoverSort) : "new";
  const [mine, found, cats] = await Promise.all([
    myListings(db, actor, shop.id),
    tab === "discover" ? discover(db, actor, shop.id, { search: sp.q, categorySlug: sp.cat || undefined, sort, inStockOnly: sp.stock === "1" }) : Promise.resolve([]),
    tab === "discover" ? listCategories(db, { activeOnly: true }) : Promise.resolve([]),
  ]);
  const readOnly = shop.status === "suspended" || shop.status === "closed";

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">{mine.length} in your shop</p>
          <h1>Products</h1>
          <p>Pick approved products from Smarttime suppliers and set your own prices. You pay the Smart Price; the difference is your margin.</p>
        </div>
        <div className="d-actions">
          <nav className="d-seg" aria-label="Product lists">
            <Link href="/seller/products" aria-current={tab === "mine" ? "page" : undefined}>My shop ({mine.length})</Link>
            <Link href="/seller/products?tab=discover" aria-current={tab === "discover" ? "page" : undefined}>Discover</Link>
          </nav>
        </div>
      </div>
      {readOnly && <p className="s-field__err" role="alert" style={{ marginBottom: "1rem" }}>Your shop is {shop.status}. Products can&apos;t be changed.</p>}

      {tab === "discover" ? (
        <section className="d-card">
          <form className="lp-filters" role="search" action="/seller/products">
            <input type="hidden" name="tab" value="discover" />
            <label className="sr-only" htmlFor="dq">Search products</label>
            <input id="dq" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Search name, brand, category" />
            <label className="sr-only" htmlFor="dcat">Category</label>
            <select id="dcat" name="cat" defaultValue={sp.cat ?? ""}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select>
            <label className="sr-only" htmlFor="dsort">Sort by</label>
            <select id="dsort" name="sort" defaultValue={sort}>{SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            <label className="lp-check"><input type="checkbox" name="stock" value="1" defaultChecked={sp.stock === "1"} /> In stock</label>
            <button className="s-btn s-btn--sm s-btn--ink" type="submit">Apply</button>
          </form>
          {found.length === 0 ? (
            <div className="s-empty"><h2>No products found</h2><p>Try another word or category. New products appear here once Smarttime approves them.</p></div>
          ) : (
            <div className="d-plist lp-list" role="table" aria-label="Products you can sell">
              <div className="d-prow lp-row d-prow--head" role="row">
                <span role="columnheader" className="c-img"><span className="sr-only">Photo</span></span>
                <span role="columnheader">Product</span>
                <span role="columnheader">Smart Price</span>
                <span role="columnheader">Suggested retail</span>
                <span role="columnheader">Est. margin</span>
                <span role="columnheader"><span className="sr-only">Action</span></span>
              </div>
              {found.map((p) => {
                const dp: DialogProduct = {
                  id: p.id, name: p.name, thumb: thumbOf(p.images), supplierDescription: p.description,
                  variants: p.variants.filter((v) => v.smartCents !== null).map((v) => ({
                    id: v.id, label: v.optionLabel || "Standard", smart: v.smartCents! / 100, lowest: Math.max(v.smartCents!, v.minPriceCents ?? 0) / 100,
                    recommended: v.recommendedCents === null ? null : v.recommendedCents / 100, stock: v.stock, price: null,
                  })),
                };
                return (
                  <div key={p.id} className="d-prow lp-row" role="row" style={{ ["--tint" as string]: p.images[0]?.tint ?? undefined }}>
                    <span role="cell" className="c-img">{p.images[0] ? <img src={thumbOf(p.images)} alt="" width={64} height={64} loading="lazy" /> : <span className="p-thumb" />}</span>
                    <span role="cell" className="nm">{p.name}
                      <small>{p.categoryName ?? "Other"} · {p.totalStock > 0 ? `${p.totalStock} in stock` : "out of stock"} · {p.supplierName} <span className="lp-ok">verified supplier</span></small>
                      <small>{[days(p.dispatchDays) && `Dispatch: ${days(p.dispatchDays)}`, p.warranty && `Warranty: ${p.warranty}`, p.returnPolicy && `Returns: ${p.returnPolicy}`].filter(Boolean).join(" · ") || "No dispatch, warranty or returns details yet."}</small>
                    </span>
                    <span role="cell" className="num">{p.smartFromCents === null ? <span className="lp-warn">Not priced yet</span> : <>{p.variants.length > 1 && "from "}{r(p.smartFromCents)}</>}</span>
                    <span role="cell" className="num">{r(p.recommendedFromCents)}</span>
                    <span role="cell" className="num lp-profit-cell">{p.profitCents === null ? "—" : r(p.profitCents)}</span>
                    <span role="cell" className="d-acts">
                      {p.inShop ? <span className="lp-in">In your shop</span>
                        : readOnly || p.smartFromCents === null ? <span className="lp-warn">Can&apos;t add yet</span>
                          : <ListingDialog mode="add" shopId={shop.id} handle={shop.handle} product={dp} />}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <p className="lp-foot">Est. margin = suggested retail price − Smart Price, before delivery and other fees. Delivery charges are set in a later phase.</p>
        </section>
      ) : (
        <section className="d-card">
          {mine.length === 0 ? (
            <div className="s-empty">
              <h2>Your shop has no products yet</h2>
              <p>Find products in Discover and set your prices.</p>
              <Link className="s-btn s-btn--ink s-btn--sm" href="/seller/products?tab=discover" style={{ marginTop: "1.2rem" }}>Open Discover</Link>
            </div>
          ) : (
            <ul className="lp-mine">
              {mine.map((m) => {
                const p = m.product;
                const url = p ? `${site.url}/s/${shop.handle}/${p.slug}` : "";
                const dp: DialogProduct | null = p && {
                  id: p.id, name: p.name, thumb: thumbOf(p.images), supplierDescription: p.description,
                  variants: m.rows.filter((x) => x.variant.smartCents !== null).map((x) => ({
                    id: x.variant.id, label: x.variant.optionLabel || "Standard", smart: x.variant.smartCents! / 100, lowest: x.lowestCents! / 100,
                    recommended: x.variant.recommendedCents === null ? null : x.variant.recommendedCents / 100, stock: x.variant.stock,
                    price: x.priceCents === null ? null : x.priceCents / 100,
                  })),
                };
                return (
                  <li key={m.listing.id} className="lp-item" data-hidden={!m.visible}>
                    <div className="lp-item__head">
                      {p?.images[0] ? <img src={thumbOf(p.images)} alt="" width={64} height={64} loading="lazy" /> : <span className="p-thumb" />}
                      <div className="nm">
                        <b>{m.listing.title || m.productName}</b>
                        <small>{m.listing.featured && <span className="lp-in">Featured</span>} {m.visible ? (shop.status === "approved" ? "Showing in your shop" : "Ready: shows once your shop is approved") : "Hidden from your shop"}</small>
                      </div>
                      <div className="d-acts">
                        {dp && !readOnly && dp.variants.length > 0 && <ListingDialog mode="edit" shopId={shop.id} handle={shop.handle} product={dp} listing={m.listing} />}
                        {!readOnly && (
                          <ActionForm action={removeListingAction} className="" confirmText={`Remove ${m.productName} from your shop?`}>
                            <input type="hidden" name="listingId" value={m.listing.id} />
                            <input type="hidden" name="handle" value={shop.handle} />
                            <button type="submit" className="s-btn s-btn--sm s-btn--line" aria-label={`Remove ${m.productName} from your shop`}>Remove</button>
                          </ActionForm>
                        )}
                      </div>
                    </div>
                    {m.issues.length > 0 && <ul className="lp-issues">{m.issues.map((i) => <li key={i}>{ISSUE[i]}</li>)}</ul>}
                    {m.rows.length > 0 && (
                      <div className="p-scroll">
                        <table className="p-table lp-table">
                          <thead><tr><th>Option</th><th className="num">Stock</th><th className="num">Smart Price</th><th className="num">Your price</th><th className="num">Margin</th></tr></thead>
                          <tbody>
                            {m.rows.map((x) => (
                              <tr key={x.variant.id}>
                                <td className="lp-opt">{x.variant.optionLabel || "Standard"} <span className="mono" style={{ color: "var(--muted)" }}>{x.variant.sku}</span></td>
                                <td className="num mono" data-label="Stock">{x.variant.stock}</td>
                                <td className="num mono" data-label="Smart Price">{r(x.variant.smartCents)}</td>
                                <td className="num mono" data-label="Your price">{r(x.priceCents)}</td>
                                <td className="num mono" data-label="Margin" style={{ color: x.profitCents !== null && x.profitCents < 0 ? "var(--bad)" : "var(--good)" }}>{r(x.profitCents)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {p && m.visible && shop.status === "approved" && (
                      <ShareTools url={url} text={`${m.listing.title || p.name}: ${r(Math.min(...m.rows.map((x) => x.priceCents ?? Infinity)))}`}
                        description={m.listing.description || p.description} photos={p.images.map((i) => `/media/products/${i.id}`)} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="lp-foot">Margin = your price − Smart Price, before delivery and other fees. If Smarttime or the supplier changes a price, options below the new lowest price are hidden until you update them.</p>
        </section>
      )}
    </>
  );
}
