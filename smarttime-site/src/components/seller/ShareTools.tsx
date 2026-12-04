"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icons";

/** Links a seller uses to promote one product: shop link, WhatsApp, Facebook, description and photos. */
export default function ShareTools({ url, text, description, photos }: { url: string; text: string; description: string; photos: string[] }) {
  const [copied, setCopied] = useState<"" | "link" | "text">("");
  const copy = (what: "link" | "text", value: string) => {
    navigator.clipboard?.writeText(value).then(() => { setCopied(what); window.setTimeout(() => setCopied(""), 1600); }).catch(() => {});
  };
  return (
    <details className="lp-share">
      <summary>Share and promote</summary>
      <div className="lp-share__body">
        <input readOnly value={url} aria-label="Product link in your shop" className="mono" onFocus={(e) => e.currentTarget.select()} />
        <div className="lp-share__row">
          <button type="button" className="s-btn s-btn--sm s-btn--line" onClick={() => copy("link", url)}><Icon id={copied === "link" ? "check" : "link"} size={14} /> {copied === "link" ? "Link copied" : "Copy link"}</button>
          <a className="s-btn s-btn--sm s-btn--line" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a className="s-btn s-btn--sm s-btn--line" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer"><Icon id="facebook" size={14} /> Facebook</a>
          <button type="button" className="s-btn s-btn--sm s-btn--line" onClick={() => copy("text", description)}><Icon id={copied === "text" ? "check" : "copy"} size={14} /> {copied === "text" ? "Copied" : "Copy description"}</button>
        </div>
        {photos.length > 0 && (
          <p className="lp-share__photos">Photos (approved for selling):{" "}
            {photos.map((p, i) => <a key={p} href={`${p}?download=1`} download>{`#${i + 1}`}</a>)}
          </p>
        )}
      </div>
    </details>
  );
}
