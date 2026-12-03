"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { ORIGINS, catLabel, margin, photosOf, productNo, rs, type Product } from "@/store/data";
import { useStore } from "@/store/state";
import { useOwnPhoto } from "@/hooks/useOwnPhoto";

/** Seller-added product: show the small preview at once, then the sharp 2000 px copy from IndexedDB. */
function OwnImg({ p, className }: { p: Product; className?: string }) {
  const hd = useOwnPhoto(p.slug, "display", !!p.hd);
  return <img className={className} src={hd ?? p.photo} alt={p.name} width={p.hd?.w ?? 600} height={p.hd?.h ?? 600} decoding="async" />;
}

export function ProductImg({ p, sizes, className, priority }: { p: Product; sizes: string; className?: string; priority?: boolean }) {
  if (p.own) return <OwnImg p={p} className={className} />;
  return (
    <img
      className={className}
      src={`${p.img}-sm.webp`}
      srcSet={`${p.img}-sm.webp 600w, ${p.img}.webp 1200w`}
      sizes={sizes}
      alt={p.name}
      width={600}
      height={Math.round(600 / p.ratio)}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
    />
  );
}

/** price: a seller's own selling price (their shop page); defaults to the catalogue price. */
export default function ProductCard({ p, wide = false, priority = false, price }: { p: Product; wide?: boolean; priority?: boolean; price?: number }) {
  const { add, seller } = useStore();
  const [done, setDone] = useState(false);
  const sell = price ?? p.price;
  const was = price === undefined ? p.was : undefined;
  const off = was ? Math.round(((was - sell) / was) * 100) : 0;

  const onAdd = () => {
    add(p.slug);
    setDone(true);
    window.setTimeout(() => setDone(false), 1400);
  };

  return (
    <article className={`pc${wide ? " pc--wide" : ""}`} style={{ ["--tint" as string]: p.tint }}>
      <div className="pc__media">
        <ProductImg p={p} sizes={wide ? "(max-width: 900px) 100vw, 50vw" : "(max-width: 900px) 50vw, 25vw"} priority={priority} />
        <span className="pc__no">{p.own ? "Seller's own" : `No. ${productNo(p)}`}</span>
        {off > 0 && <span className="pc__off">−{off}%</span>}
        {p.own && photosOf(p).length > 1 && <span className="pc__count">{photosOf(p).length} photos</span>}
      </div>
      <div className="pc__body">
        <p className="pc__meta">{catLabel(p.category)} · {ORIGINS[p.origin].label}</p>
        <h3 className="pc__name">{p.own ? p.name : <Link href={`/shop/${p.slug}`}>{p.name}</Link>}</h3>
        <div className="pc__foot">
          <p className="pc__price">
            <b>{rs(sell)}</b>
            {was && <s aria-label={`was ${rs(was)}`}>{rs(was)}</s>}
          </p>
          {!p.own && <button className="pc__add" type="button" onClick={onAdd} data-done={done} aria-label={done ? `${p.name} added to cart` : `Add ${p.name} to cart`}>
            <Icon id={done ? "check" : "bag"} size={18} />
          </button>}
        </div>
      </div>
      {seller && (
        <div className="pc__stub">
          <div><span>Smart Price</span><b>{rs(p.smart)}</b></div>
          <div><span>Your profit</span><b>{rs(sell - p.smart)} · {margin(p, sell)}%</b></div>
        </div>
      )}
    </article>
  );
}
