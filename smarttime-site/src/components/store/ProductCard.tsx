"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { ORIGINS } from "@/store/data";
import { type StoreItem } from "@/store/item";
import { useStore, type NewLine } from "@/store/state";

export function ProductImg({ p, sizes, className, priority, base }: { p: StoreItem; sizes: string; className?: string; priority?: boolean; base?: { base: string; w: number; h: number } }) {
  const img = base?.base ?? p.img;
  const w = base?.w ?? 600, h = base ? base.h : Math.round(600 / p.ratio);
  if (!img) return <span className={`${className ?? ""} s-noimg`} role="img" aria-label={`${p.name} (no photo yet)`} />;
  return (
    <img
      className={className}
      src={`${img}-sm.webp`}
      srcSet={`${img}-sm.webp 600w, ${img}.webp 1200w`}
      sizes={sizes}
      alt={p.name}
      width={base ? w : 600}
      height={base ? h : Math.round(600 / p.ratio)}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
    />
  );
}

/** What goes into the cart for one variant of an item. */
export function lineFor(p: StoreItem, v: StoreItem["variants"][number]): NewLine {
  return {
    variantId: v.id, productId: p.id, name: p.name, option: p.variants.length > 1 ? v.label : "", price: v.price,
    img: p.img ? `${p.img}-sm.webp` : "", tint: p.tint, href: p.href, shop: p.shop?.handle ?? null, max: v.stock,
  };
}

/** "Rs 3,950.00": cards always show two decimals, like smarttime.lk. */
const money = (n: number) => `Rs ${n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * A product in a grid: origin, name, photo, original (struck through) and selling price, stock, warranty and a round
 * cart button. Signed-in resellers also see the company price and their profit at this price; shoppers never do.
 * `wide` is accepted for older callers and ignored: every card has the same layout.
 */
export default function ProductCard({ p, priority = false }: { p: StoreItem; wide?: boolean; priority?: boolean }) {
  const { add, seller } = useStore();
  const [done, setDone] = useState(false);
  const inStock = p.variants.filter((v) => v.stock > 0);
  const single = p.variants.length === 1;
  const origin = p.origin ? ORIGINS[p.origin].si ?? ORIGINS[p.origin].label : p.categoryLabel;

  const onAdd = () => {
    add(lineFor(p, inStock[0]));
    setDone(true);
    window.setTimeout(() => setDone(false), 1400);
  };

  return (
    <article className="lp-card pc2">
      <p className="lp-card__origin" lang={p.origin ? "si" : undefined}>{origin}</p>
      <h3 className="lp-card__name"><Link href={p.href}>{p.name}</Link></h3>
      <Link className="lp-card__img" href={p.href} tabIndex={-1} aria-hidden="true">
        <ProductImg p={p} sizes="(max-width: 900px) 50vw, 25vw" priority={priority} />
        {inStock.length === 0 && <span className="lp-card__tag pc2__off">Sold out</span>}
      </Link>
      <div className="lp-card__row">
        <dl className="lp-card__facts">
          {p.original !== undefined && <div className="lp-card__was"><dt>Original Price:</dt><dd><s>{money(p.original)}</s></dd></div>}
          <div><dt>Selling Price:</dt><dd>{!single && "from "}{money(p.price)}</dd></div>
          <div><dt>Stock:</dt><dd>{p.stock}</dd></div>
          <div><dt>Warranty:</dt><dd>{p.warranty ?? ""}</dd></div>
        </dl>
        {single && inStock.length > 0 ? (
          <button className={`lp-cartbtn${done ? " lp-cartbtn--done" : ""}`} type="button" onClick={onAdd} aria-label={done ? `${p.name} added to cart` : `Add ${p.name} to cart`}>
            <Icon id={done ? "check" : "cartPlus"} size={22} />
          </button>
        ) : (
          <Link className={`lp-cartbtn${inStock.length ? "" : " pc2__btn-off"}`} href={p.href} aria-label={inStock.length ? `Choose an option of ${p.name}` : `${p.name} is sold out`}>
            <Icon id={inStock.length ? "cartPlus" : "chevron"} size={22} />
          </Link>
        )}
      </div>
      {seller && p.smart !== undefined && (
        <div className="lp-card__pills">
          <span className="lp-pill lp-pill--smart">Company price: {money(p.smart)}</span>
          <span className="lp-pill lp-pill--profit">Profit: {money(Math.round((p.price - p.smart) * 100) / 100)}</span>
        </div>
      )}
    </article>
  );
}
