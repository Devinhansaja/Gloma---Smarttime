"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icons";

/** The seller's shop link with copy and share buttons. */
export default function ShopLink({ url, name, approved }: { url: string; name: string; approved: boolean }) {
  const [copied, setCopied] = useState(false);
  const msg = `Shop ${name} on Smarttime: cash on delivery, island-wide. ${url}`;
  return (
    <section className="d-card" aria-labelledby="sl-title">
      <div className="d-card__head"><h2 id="sl-title">Your shop link</h2>{approved && <Link href={new URL(url).pathname}>Open</Link>}</div>
      <div className="d-link">
        <Icon id="link" size={18} />
        <code>{url}</code>
        <button className="s-btn s-btn--line s-btn--sm" type="button" onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1600); })}>
          <Icon id={copied ? "check" : "copy"} size={15} /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {approved ? (
        <div className="s-share" style={{ marginTop: "1rem" }}>
          <a className="fb" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon id="facebook" size={14} /> Share on Facebook</a>
          <a className="s-wa" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
        </div>
      ) : <p style={{ fontSize: ".85rem", color: "var(--muted)", marginTop: "1rem" }}>Your shop goes live at this link once Smarttime approves it. You can set it up now.</p>}
    </section>
  );
}
