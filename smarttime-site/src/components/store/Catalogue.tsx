"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import ProductCard from "./ProductCard";
import { CATEGORIES, ORIGINS, PRODUCTS, catLabel, type Origin } from "@/store/data";

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "deals", label: "Biggest discount" },
  { id: "low", label: "Price: low to high" },
  { id: "high", label: "Price: high to low" },
  { id: "profit", label: "Seller profit" },
];

export type CatalogueQuery = { cat?: string; origin?: string; sort?: string; q?: string };

export default function Catalogue({ query }: { query: CatalogueQuery }) {
  const router = useRouter();
  const cat = CATEGORIES.some((c) => c.id === query.cat) ? query.cat! : "";
  const origin = (query.origin && query.origin in ORIGINS ? query.origin : "") as Origin | "";
  const sort = SORTS.some((s) => s.id === query.sort) ? query.sort! : "featured";
  const rawQ = (query.q ?? "").trim().slice(0, 60);
  const q = rawQ.toLowerCase();

  const href = (patch: Record<string, string>) => {
    const n = new URLSearchParams();
    const cur: Record<string, string> = { cat, origin, sort: sort === "featured" ? "" : sort, q: rawQ };
    for (const [k, v] of Object.entries(cur)) if (v) n.set(k, v);
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    const s = n.toString();
    return s ? `/shop?${s}` : "/shop";
  };

  const list = useMemo(() => {
    let l = PRODUCTS.filter((p) =>
      (!cat || p.category === cat) &&
      (!origin || p.origin === origin) &&
      (!q || `${p.name} ${p.blurb} ${catLabel(p.category)}`.toLowerCase().includes(q)));
    const off = (p: (typeof l)[number]) => (p.was ? (p.was - p.price) / p.was : 0);
    if (sort === "deals") l = [...l].sort((a, b) => off(b) - off(a));
    if (sort === "low") l = [...l].sort((a, b) => a.price - b.price);
    if (sort === "high") l = [...l].sort((a, b) => b.price - a.price);
    if (sort === "profit") l = [...l].sort((a, b) => (b.price - b.smart) - (a.price - a.smart));
    return l;
  }, [cat, origin, sort, q]);

  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, PRODUCTS.filter((p) => p.category === c.id).length])), []);
  const title = cat ? catLabel(cat) : origin ? ORIGINS[origin].label : q ? `“${rawQ}”` : "";
  // landscape photos get a double-width "feature" card when the full list is shown
  const wideAt = (i: number) => !cat && !q && sort === "featured" && (i === 0 || i === 9);

  return (
    <>
      <section className="s-mast">
        <div className="s-wrap s-mast__row">
          <div>
            <p className="s-label">Smarttime catalogue · ලංකාවේ සැමට</p>
            <h1>{title ? <>{title}</> : <>The <em>Cata</em>logue</>}</h1>
            <p>Imported, locally made and branded goods. Switch the header to <b>Seller</b> to see the Smart Price and your profit on every item.</p>
          </div>
          <dl className="s-mast__stats">
            <div><dt className="s-label">Products</dt><dd><b>{String(PRODUCTS.length).padStart(2, "0")}</b></dd></div>
            <div><dt className="s-label">Categories</dt><dd><b>{String(CATEGORIES.length).padStart(2, "0")}</b></dd></div>
            <div><dt className="s-label">Origins</dt><dd><b>03</b></dd></div>
          </dl>
        </div>
      </section>

      <div className="s-wrap s-cat">
        <aside className="s-rail" aria-label="Filters">
          <div>
            <h2 className="s-label">Index</h2>
            <ul className="s-index s-index--cats">
              <li>
                <Link href={href({ cat: "" })} aria-current={!cat ? "true" : undefined}>
                  <span className="n">00</span><span>All products</span><span className="c">{PRODUCTS.length}</span>
                </Link>
              </li>
              {CATEGORIES.map((c, i) => (
                <li key={c.id}>
                  <Link href={href({ cat: c.id })} aria-current={cat === c.id ? "true" : undefined}>
                    <span className="n">{String(i + 1).padStart(2, "0")}</span>
                    <span>{c.label}{c.si && <small>{c.si}</small>}</span>
                    <span className="c">{counts[c.id]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="s-rail__origins">
            <h2 className="s-label">Origin</h2>
            <ul className="s-index">
              {(Object.keys(ORIGINS) as Origin[]).map((o, i) => (
                <li key={o}>
                  <Link href={href({ origin: origin === o ? "" : o })} aria-current={origin === o ? "true" : undefined}>
                    <span className="n">{String.fromCharCode(65 + i)}</span>
                    <span>{ORIGINS[o].label}{ORIGINS[o].si && <small>{ORIGINS[o].si}</small>}</span>
                    <span className="c">{PRODUCTS.filter((p) => p.origin === o).length}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div>
          <div className="s-tools">
            <div className="s-chips" role="group" aria-label="Origin">
              {(["", "imported", "local", "branded"] as const).map((o) => (
                <Link key={o || "all"} className="s-chip" href={href({ origin: o })} aria-pressed={origin === o}>
                  {o ? ORIGINS[o].label : "All origins"}
                </Link>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: ".8rem" }}>
              <p className="s-tools__count" aria-live="polite"><b>{list.length}</b> of {PRODUCTS.length}</p>
              <label className="sr-only" htmlFor="s-sort">Sort by</label>
              <select id="s-sort" className="s-select" value={sort} onChange={(e) => router.push(href({ sort: e.target.value === "featured" ? "" : e.target.value }), { scroll: false })}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="s-empty">
              <h2>Nothing matches yet</h2>
              <p>Try another word, or clear the filters.</p>
              <Link className="s-btn s-btn--ink s-btn--sm" href="/shop" style={{ marginTop: "1.2rem" }}>Clear filters</Link>
            </div>
          ) : (
            <div className="s-grid">
              {list.map((p, i) => <ProductCard key={p.slug} p={p} wide={wideAt(i)} priority={i < 3} />)}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
