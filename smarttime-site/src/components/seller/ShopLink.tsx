"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { PRODUCTS, SELLER, thumb } from "@/store/data";
import { useStore } from "@/store/state";

export default function ShopLink() {
  const { mine, own } = useStore();
  const [url, setUrl] = useState(`/s/${SELLER.handle}`);
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(`${window.location.origin}/s/${SELLER.handle}`), []);
  const picks = [...own, ...PRODUCTS].filter((p) => mine.includes(p.slug)).slice(0, 6);
  const msg = `Shop ${SELLER.shop} on Smarttime: cash on delivery, island-wide. ${url}`;

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">Joined {SELLER.joined}</p>
          <h1>My shop</h1>
          <p>Your shop link is what you share. Customers see your products at your prices.</p>
        </div>
        <Link className="s-btn s-btn--ink s-btn--sm" href={`/s/${SELLER.handle}`}><Icon id="store" size={16} /> Open my shop</Link>
      </div>

      <div className="d-grid">
        <section className="d-card d-span-8" aria-labelledby="sl-title">
          <div className="d-card__head"><h2 id="sl-title">Your shop link</h2></div>
          <div className="d-link">
            <Icon id="link" size={18} />
            <code>{url}</code>
            <button className="s-btn s-btn--line s-btn--sm" type="button" onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1600); })}>
              <Icon id={copied ? "check" : "copy"} size={15} /> {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="s-share" style={{ marginTop: "1rem" }}>
            <a className="fb" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon id="facebook" size={14} /> Share on Facebook</a>
            <a className="s-wa" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          </div>
          <p style={{ fontSize: ".82rem", color: "var(--muted)", marginTop: "1rem" }}>In this preview the link opens the sample shop on this site.</p>
        </section>

        <section className="d-card d-span-4" aria-labelledby="sp-title">
          <div className="d-card__head"><h2 id="sp-title">In your window</h2><Link href="/seller/products">Edit</Link></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: ".5rem" }}>
            {picks.map((p) => <img key={p.slug} src={thumb(p)} alt={p.name} width={120} height={120} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12, background: p.tint }} />)}
          </div>
          <p className="mono" style={{ fontSize: ".8rem", color: "var(--muted)", marginTop: ".8rem" }}>{mine.length} products listed</p>
        </section>
      </div>
    </>
  );
}
