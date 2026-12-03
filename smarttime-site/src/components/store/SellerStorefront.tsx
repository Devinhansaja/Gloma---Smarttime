"use client";

import ProductCard from "./ProductCard";
import { PRODUCTS, SELLER } from "@/store/data";
import { useStore } from "@/store/state";

/** A seller's public shop: the products they picked, at the prices they set. */
export default function SellerStorefront() {
  const { mine, prices, own } = useStore();
  const list = [...own, ...PRODUCTS].filter((p) => mine.includes(p.slug));
  return (
    <>
      <section className="s-mast">
        <div className="s-wrap s-mast__row">
          <div>
            <p className="s-label">A shop on Smarttime · sample</p>
            <h1>{SELLER.shop}</h1>
            <p>Hand-picked from the Smarttime catalogue. Cash on delivery, island-wide.</p>
          </div>
          <dl className="s-mast__stats">
            <div><dt className="s-label">Products</dt><dd><b>{String(list.length).padStart(2, "0")}</b></dd></div>
            <div><dt className="s-label">Since</dt><dd><b>{SELLER.joined.slice(0, 4)}</b></dd></div>
            <div><dt className="s-label">Payment</dt><dd><b>COD</b></dd></div>
          </dl>
        </div>
      </section>
      <div className="s-wrap" style={{ paddingBlock: "2rem 5rem" }}>
        <div className="s-grid s-grid--4">
          {list.map((p, i) => <ProductCard key={p.slug} p={p} price={prices[p.slug] ?? p.price} priority={i < 4} />)}
        </div>
      </div>
    </>
  );
}
