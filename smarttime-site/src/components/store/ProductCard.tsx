"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { ORIGINS } from "@/store/data";
import { marginPct, rs, type StoreItem } from "@/store/item";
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

export default function ProductCard({ p, wide = false, priority = false }: { p: StoreItem; wide?: boolean; priority?: boolean }) {
  const { add, seller } = useStore();
  const [done, setDone] = useState(false);
  const inStock = p.variants.filter((v) => v.stock > 0);
  const single = p.variants.length === 1;

  const onAdd = () => {
    add(lineFor(p, inStock[0]));
    setDone(true);
    window.setTimeout(() => setDone(false), 1400);
  };

  return (
    <article className={`pc${wide ? " pc--wide" : ""}`} style={{ ["--tint" as string]: p.tint }}>
      <div className="pc__media">
        <ProductImg p={p} sizes={wide ? "(max-width: 900px) 100vw, 50vw" : "(max-width: 900px) 50vw, 25vw"} priority={priority} />
        <span className="pc__no">No. {p.no}</span>
        {inStock.length === 0 && <span className="pc__off">Sold out</span>}
        {p.images.length > 1 && <span className="pc__count">{p.images.length} photos</span>}
      </div>
      <div className="pc__body">
        <p className="pc__meta">{p.categoryLabel}{p.origin ? ` · ${ORIGINS[p.origin].label}` : ""}</p>
        <h3 className="pc__name"><Link href={p.href}>{p.name}</Link></h3>
        <div className="pc__foot">
          <p className="pc__price"><b>{!single && <small>from </small>}{rs(p.price)}</b></p>
          {single && inStock.length > 0 ? (
            <button className="pc__add" type="button" onClick={onAdd} data-done={done} aria-label={done ? `${p.name} added to cart` : `Add ${p.name} to cart`}>
              <Icon id={done ? "check" : "bag"} size={18} />
            </button>
          ) : (
            <Link className="pc__add" href={p.href} aria-label={inStock.length ? `Choose an option of ${p.name}` : `${p.name} is sold out`}>
              <Icon id="chevron" size={18} />
            </Link>
          )}
        </div>
      </div>
      {seller && p.smart !== undefined && (
        <div className="pc__stub">
          <div><span>Company price</span><b>{rs(p.smart)}</b></div>
          <div><span>Margin at this price</span><b>{rs(Math.round((p.price - p.smart) * 100) / 100)} · {marginPct(p.price, p.smart)}%</b></div>
        </div>
      )}
    </article>
  );
}
