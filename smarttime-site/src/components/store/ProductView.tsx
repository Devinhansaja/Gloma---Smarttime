"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ProductCard, { ProductImg } from "./ProductCard";
import { Icon } from "@/components/ui/Icons";
import { DELIVERY_FEE, ORIGINS, PRODUCTS, catLabel, productNo, rs, type Product } from "@/store/data";
import { useStore } from "@/store/state";

export default function ProductView({ p }: { p: Product }) {
  const { add, setDrawer, mine, toggleMine, prices, setPrice, ready } = useStore();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("");
  const frame = useRef<HTMLDivElement>(null);

  // margin studio: the seller picks a selling price between cost + 5% and catalogue price + 30%
  const min = Math.ceil((p.smart * 1.05) / 50) * 50;
  const max = Math.floor((p.price * 1.3) / 50) * 50;
  const [sell, setSell] = useState(p.price);
  useEffect(() => { if (ready && prices[p.slug]) setSell(prices[p.slug]); }, [ready, prices, p.slug]);
  useEffect(() => setUrl(window.location.href), []);
  const prof = sell - p.smart;
  const pct = Math.round((prof / sell) * 100);
  const inShop = mine.includes(p.slug);

  const off = p.was ? Math.round(((p.was - p.price) / p.was) * 100) : 0;
  const stockPct = Math.min(100, Math.round((p.stock / 60) * 100));
  const related = [...PRODUCTS.filter((x) => x.category === p.category && x.slug !== p.slug), ...PRODUCTS.filter((x) => x.category !== p.category && x.origin === p.origin)].slice(0, 4);

  const onMove = (e: React.MouseEvent) => {
    const r = frame.current!.getBoundingClientRect();
    frame.current!.querySelector("img")!.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
  };
  const share = `${p.name}: ${rs(p.price)}`;

  return (
    <div className="s-wrap">
      <nav className="s-crumbs" aria-label="Breadcrumb">
        <Link href="/shop">Catalogue</Link><span aria-hidden="true">/</span>
        <Link href={`/shop?cat=${p.category}`}>{catLabel(p.category)}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">No. {productNo(p)}</span>
      </nav>

      <div className="s-pd">
        <div className="s-pd__media">
          <div
            ref={frame}
            className="s-frame"
            style={{ ["--tint" as string]: p.tint }}
            data-zoom={zoom}
            onMouseEnter={() => setZoom(true)}
            onMouseLeave={() => setZoom(false)}
            onMouseMove={onMove}
          >
            <ProductImg p={p} sizes="(max-width: 900px) 100vw, 55vw" priority />
            <span className="s-frame__no">No. {productNo(p)}</span>
            <span className="s-frame__hint" aria-hidden="true">Hover to zoom</span>
          </div>
          <div className="s-tags">
            <span className="s-tag">{ORIGINS[p.origin].label}{ORIGINS[p.origin].si ? ` · ${ORIGINS[p.origin].si}` : ""}</span>
            <span className="s-tag">{catLabel(p.category)}</span>
            <span className="s-tag">Cash on delivery</span>
          </div>
        </div>

        <div>
          <p className="s-label">{catLabel(p.category)}</p>
          <h1 style={{ marginTop: ".5rem" }}>{p.name}</h1>
          <p className="s-pd__blurb">{p.blurb}</p>

          <div className="s-price">
            <b>{rs(p.price)}</b>
            {p.was && <s>{rs(p.was)}</s>}
            {off > 0 && <span className="s-save">Save {off}%</span>}
          </div>

          <div className="s-facts">
            <div>
              <span className="s-label">Stock</span>
              <b>{p.stock} available</b>
              <div className="s-meter" aria-hidden="true"><span style={{ width: `${stockPct}%` }} /></div>
            </div>
            <div><span className="s-label">Warranty</span><b>{p.warranty ?? "No warranty"}</b></div>
            <div><span className="s-label">Delivery</span><b>{rs(DELIVERY_FEE)} · COD</b></div>
          </div>

          <div className="s-buy">
            <div className="s-qty">
              <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="One less"><Icon id="minus" size={16} /></button>
              <output aria-live="polite" aria-label="Quantity">{qty}</output>
              <button type="button" onClick={() => setQty((n) => Math.min(p.stock, n + 1))} aria-label="One more"><Icon id="plus" size={16} /></button>
            </div>
            <button className="s-btn s-btn--ink" type="button" onClick={() => { add(p.slug, qty); setAdded(true); setDrawer(true); window.setTimeout(() => setAdded(false), 1600); }}>
              <Icon id={added ? "check" : "bag"} size={18} /> {added ? "Added to cart" : "Add to cart"}
            </button>
            <button className="s-btn s-btn--blue" type="button" onClick={() => { add(p.slug, qty); router.push("/checkout"); }}>Buy now</button>
          </div>

          <div className="s-share">
            <span className="s-label" style={{ marginRight: ".3rem" }}>Share</span>
            <a className="fb" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon id="facebook" size={14} /> Facebook</a>
            <a className="s-wa" href={`https://wa.me/?text=${encodeURIComponent(`${share} ${url}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1600); }); }}>
              <Icon id={copied ? "check" : "link"} size={14} /> {copied ? "Link copied" : "Copy link"}
            </button>
          </div>

          <section className="s-studio" aria-labelledby="studio-title">
            <div className="s-studio__head">
              <div>
                <p className="s-label">For sellers · Margin studio</p>
                <h2 id="studio-title">Set your price, see your profit</h2>
              </div>
              <Icon id="coins" size={30} />
            </div>
            <div className="s-studio__row">
              <div><span className="s-label">Smart Price</span><b>{rs(p.smart)}</b></div>
              <div><span className="s-label">You sell at</span><b>{rs(sell)}</b></div>
              <div><span className="s-label">Your profit</span><b className="up">{rs(prof)} · {pct}%</b></div>
            </div>
            <label className="sr-only" htmlFor="studio-range">Your selling price</label>
            <input id="studio-range" className="s-range" type="range" min={min} max={max} step={50} value={sell}
              onChange={(e) => setSell(Number(e.target.value))} aria-valuetext={`${rs(sell)}, profit ${rs(prof)}`} />
            <div className="s-range__ends"><span>{rs(min)}</span><span>Catalogue {rs(p.price)}</span><span>{rs(max)}</span></div>
            <div className="s-studio__foot">
              <p>Sell 10 of these and you keep <b className="mono">{rs(prof * 10)}</b>.</p>
              <button
                type="button"
                className={`s-btn s-btn--sm ${inShop ? "s-btn--done" : "s-btn--line"}`}
                onClick={() => { setPrice(p.slug, sell); if (!inShop) toggleMine(p.slug); }}
              >
                <Icon id={inShop ? "check" : "store"} size={16} /> {inShop ? `In your shop at ${rs(prices[p.slug] ?? p.price)}` : "Add to my shop"}
              </button>
            </div>
          </section>

          <ol className="s-details" aria-label="Details">
            {p.details.map((d, i) => <li key={d}><span>{String(i + 1).padStart(2, "0")}</span>{d}</li>)}
          </ol>
        </div>
      </div>

      {related.length > 0 && (
        <section className="s-section">
          <div className="s-section__head">
            <h2>You may also like</h2>
            <Link className="s-btn s-btn--line s-btn--sm" href={`/shop?cat=${p.category}`}>More in {catLabel(p.category)}</Link>
          </div>
          <div className="s-grid s-grid--4">
            {related.map((x) => <ProductCard key={x.slug} p={x} />)}
          </div>
        </section>
      )}
    </div>
  );
}
