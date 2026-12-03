"use client";

import Link from "next/link";
import { useState } from "react";
import ProductForm from "./ProductForm";
import PriceEditor from "./PriceEditor";
import PhotoViewer from "./PhotoViewer";
import { resLabel } from "@/store/photos";
import { Icon } from "@/components/ui/Icons";
import { PRODUCTS, catLabel, photosOf, productNo, rs, thumb, type Product } from "@/store/data";
import { useStore } from "@/store/state";

export default function ProductsManager({ tab }: { tab: "mine" | "catalogue" }) {
  const { mine, toggleMine, prices, own, removeOwn, saveError } = useStore();
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null); // own product: full edit
  const [pricing, setPricing] = useState<Product | null>(null); // catalogue product: price only
  const all = [...own, ...PRODUCTS];
  const list = tab === "mine" ? all.filter((p) => mine.includes(p.slug)) : PRODUCTS;
  const sellOf = (slug: string, base: number) => prices[slug] ?? base;
  const maxProfit = Math.max(...all.map((p) => sellOf(p.slug, p.price) - p.smart));

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">{mine.length} in your shop · {PRODUCTS.length} in the catalogue</p>
          <h1>Products</h1>
          <p>Add products from the catalogue, or add your own. The bar shows what you keep on each sale.</p>
        </div>
        <div className="d-actions">
          <nav className="d-seg" aria-label="Product lists">
            <Link href="/seller/products" aria-current={tab === "mine" ? "page" : undefined}>My shop ({mine.length})</Link>
            <Link href="/seller/products?tab=catalogue" aria-current={tab === "catalogue" ? "page" : undefined}>Catalogue ({PRODUCTS.length})</Link>
          </nav>
          <button className="s-btn s-btn--ink s-btn--sm" type="button" onClick={() => setAdding(true)}><Icon id="plus" size={16} /> Add new product</button>
        </div>
      </div>
      {saveError && <p className="s-field__err" role="alert" style={{ marginBottom: "1rem" }}>This browser&apos;s storage is full, so the last change was not saved. Remove a product or use smaller photos.</p>}

      <section className="d-card">
        {list.length === 0 ? (
          <div className="s-empty">
            <h2>Your shop has no products yet</h2>
            <p>Pick some from the catalogue, or add your own product.</p>
            <Link className="s-btn s-btn--ink s-btn--sm" href="/seller/products?tab=catalogue" style={{ marginTop: "1.2rem" }}>Open the catalogue</Link>
          </div>
        ) : (
          <div className="d-plist" role="table" aria-label={tab === "mine" ? "Products in your shop" : "Catalogue products"}>
            <div className="d-prow d-prow--head" role="row">
              <span role="columnheader" className="c-img"><span className="sr-only">Photo</span></span>
              <span role="columnheader">Product</span>
              <span role="columnheader">Smart Price</span>
              <span role="columnheader">You sell at</span>
              <span role="columnheader">Your profit</span>
              <span role="columnheader"><span className="sr-only">Action</span></span>
            </div>
            {list.map((p) => {
              const sell = sellOf(p.slug, p.price);
              const prof = sell - p.smart;
              const inShop = mine.includes(p.slug);
              return (
                <div key={p.slug} className="d-prow" role="row" style={{ ["--tint" as string]: p.tint }}>
                  <span role="cell" className="c-img">
                    {p.hd ? (
                      <button type="button" className="d-zoom" onClick={() => setViewing(p)} aria-label={`View ${p.name} photos full size (${photosOf(p).length})`}>
                        <img src={thumb(p)} alt="" width={64} height={64} />
                        <span className="d-zoom__tag">{resLabel(p.hd.w, p.hd.h) || "HD"}{photosOf(p).length > 1 && ` · ${photosOf(p).length}`}</span>
                      </button>
                    ) : <img src={thumb(p)} alt="" width={64} height={64} />}
                  </span>
                  <span role="cell" className="nm">{p.own ? p.name : <Link href={`/shop/${p.slug}`}>{p.name}</Link>}<small>{p.own ? <span className="d-own">Your product</span> : `No. ${productNo(p)}`} · {catLabel(p.category)} · {p.stock} in stock</small></span>
                  <span role="cell" className="num">{rs(p.smart)}</span>
                  <span role="cell" className="num">{rs(sell)}</span>
                  <span role="cell" className="d-bar">
                    <span className="d-bar__val">{rs(prof)} <small>· {Math.round((prof / sell) * 100)}%</small></span>
                    <span className="d-bar__track" aria-hidden="true"><span style={{ width: `${Math.max(6, (prof / maxProfit) * 100)}%` }} /></span>
                  </span>
                  <span role="cell" className="d-acts">
                    {inShop && (
                      <button
                        type="button"
                        className="s-btn s-btn--sm s-btn--line d-edit"
                        onClick={() => (p.own ? setEditing(p) : setPricing(p))}
                        aria-label={p.own ? `Edit ${p.name}` : `Edit your price for ${p.name}`}
                        title={p.own ? "Edit product" : "Edit your price"}
                      >
                        <Icon id="sliders" size={15} /> <span>{p.own ? "Edit" : "Price"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`s-btn s-btn--sm ${inShop ? "s-btn--line" : "s-btn--ink"}`}
                      onClick={() => {
                        if (!p.own) return toggleMine(p.slug);
                        if (window.confirm(`Delete "${p.name}"? It is your own product, so it will be removed from this browser.`)) removeOwn(p.slug);
                      }}
                      aria-label={p.own ? `Delete ${p.name}` : inShop ? `Remove ${p.name} from your shop` : `Add ${p.name} to your shop`}
                    >
                      <Icon id={p.own ? "trash" : inShop ? "minus" : "plus"} size={15} /> {p.own ? "Delete" : inShop ? "Remove" : "Add"}
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <p style={{ fontSize: ".85rem", color: "var(--muted)", marginTop: "1rem" }}>
        Use <b>Edit</b> to change your own products, and <b>Price</b> to set your selling price on catalogue products.
      </p>
      <ProductForm open={adding || !!editing} editing={editing} onClose={() => { setAdding(false); setEditing(null); }} />
      <PriceEditor p={pricing} onClose={() => setPricing(null)} />
      <PhotoViewer p={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
