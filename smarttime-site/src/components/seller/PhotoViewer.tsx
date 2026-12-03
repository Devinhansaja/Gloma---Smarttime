"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { useOwnPhoto } from "@/hooks/useOwnPhoto";
import { fmtBytes, resLabel } from "@/store/photos";
import { photosOf, type Product } from "@/store/data";

function Thumb({ slug, i, on, onPick, label }: { slug: string; i: number; on: boolean; onPick: () => void; label: string }) {
  const url = useOwnPhoto(slug, "display", true, i);
  return (
    <button type="button" className="pv__thumb" aria-current={on} onClick={onPick} aria-label={label}>
      {url ? <img src={url} alt="" /> : <span aria-hidden="true">{i + 1}</span>}
    </button>
  );
}

/** Full-screen gallery for a seller-added product's photos, each at full resolution. */
export default function PhotoViewer({ p, onClose }: { p: Product | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const list = p ? photosOf(p) : [];
  const n = list.length;
  const url = useOwnPhoto(p?.slug ?? "", "original", !!p, i);
  const info = list[i];

  useEffect(() => {
    const d = ref.current!;
    if (p && !d.open) { setI(0); setFull(false); d.showModal(); }
    if (!p && d.open) d.close();
  }, [p]);

  const go = (k: number) => { setFull(false); setI((x) => (x + k + n) % n); };
  const onKey = (e: React.KeyboardEvent) => {
    if (n < 2) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
  };

  return (
    <dialog ref={ref} className="pv" onClose={() => { setFull(false); onClose(); }} onKeyDown={onKey} aria-label={p ? `${p.name}, photos` : "Photos"}>
      {p && info && (
        <>
          <div className="pv__bar">
            <div>
              <b>{p.name}</b>
              <span className="mono">
                {n > 1 && `Photo ${i + 1} of ${n} · `}{info.w} × {info.h}{resLabel(info.w, info.h) && ` · ${resLabel(info.w, info.h)}`} · {fmtBytes(info.bytes)}
              </span>
            </div>
            <div style={{ display: "flex", gap: ".5rem" }}>
              {url && <a className="s-btn s-btn--line s-btn--sm" href={url} target="_blank" rel="noopener">Open original</a>}
              <button className="s-iconbtn" type="button" onClick={onClose} aria-label="Close photos"><Icon id="close" size={18} /></button>
            </div>
          </div>
          <div className="pv__stage" data-full={full}>
            <button type="button" className="pv__img" onClick={() => setFull((v) => !v)} aria-pressed={full} aria-label={full ? "Fit photo to screen" : "Show photo at actual size"}>
              {url ? <img key={i} src={url} alt={`${p.name}, photo ${i + 1}`} /> : <span className="pv__loading">Loading…</span>}
            </button>
          </div>
          {n > 1 && (
            <>
              <button type="button" className="pv__nav pv__nav--prev" onClick={() => go(-1)} aria-label="Previous photo"><Icon id="arrowLeft" size={20} /></button>
              <button type="button" className="pv__nav pv__nav--next" onClick={() => go(1)} aria-label="Next photo"><Icon id="arrowLeft" size={20} /></button>
              <div className="pv__strip" role="group" aria-label="All photos">
                {list.map((_, k) => <Thumb key={k} slug={p.slug} i={k} on={k === i} onPick={() => { setFull(false); setI(k); }} label={`Photo ${k + 1}${k === 0 ? " (cover)" : ""}`} />)}
              </div>
            </>
          )}
          <p className="pv__hint" data-strip={n > 1}>{full ? "Actual size: scroll to look around. Click to fit." : n > 1 ? "Click the photo for actual size. Arrow keys switch photos." : "Click the photo to see it at actual size."}</p>
        </>
      )}
    </dialog>
  );
}
