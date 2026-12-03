"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { rs, thumb, type Product } from "@/store/data";
import { useStore } from "@/store/state";

/** Edit the seller's selling price for a catalogue product. The Smart Price is set by Smarttime. */
export default function PriceEditor({ p, onClose }: { p: Product | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { prices, setPrice } = useStore();
  const [v, setV] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const d = ref.current!;
    if (p && !d.open) { setV(String(prices[p.slug] ?? p.price)); setErr(""); d.showModal(); }
    if (!p && d.open) d.close();
  }, [p, prices]);

  if (!p) return <dialog ref={ref} className="d-dialog d-dialog--sm" onClose={onClose} />;

  const min = p.smart + 50, max = Math.round(p.price * 1.5);
  const n = Number(v);
  const prof = n > p.smart ? n - p.smart : 0;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(n) || v.trim() === "") return setErr("Enter a price.");
    if (n < min) return setErr(`The lowest price is ${rs(min)} (Smart Price ${rs(p.smart)} + Rs 50).`);
    if (n > max) return setErr(`The highest price is ${rs(max)}.`);
    setPrice(p.slug, Math.round(n));
    onClose();
  };

  return (
    <dialog ref={ref} className="d-dialog d-dialog--sm" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="pe-title">
      <form className="d-dialog__in" noValidate onSubmit={save}>
        <div className="s-drawer__head">
          <div>
            <p className="s-label">Catalogue product</p>
            <h2 id="pe-title" style={{ fontWeight: 600 }}>Edit your price</h2>
          </div>
          <button className="s-iconbtn" type="button" onClick={onClose} aria-label="Close"><Icon id="arrowLeft" size={18} /></button>
        </div>
        <div className="d-dialog__body" style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
          <div className="pe-item">
            <img src={thumb(p)} alt="" width={64} height={64} />
            <div><b>{p.name}</b><span className="mono">Smart Price {rs(p.smart)} · catalogue {rs(p.price)}</span></div>
          </div>
          <div className="s-field">
            <label htmlFor="pe-price">Your selling price (Rs)</label>
            <input id="pe-price" inputMode="numeric" value={v} onChange={(e) => { setV(e.target.value); setErr(""); }} aria-invalid={!!err} aria-describedby={err ? "pe-err" : "pe-help"} />
            {err ? <span id="pe-err" className="s-field__err">{err}</span> : <span id="pe-help" style={{ fontSize: ".8rem", color: "var(--muted)" }}>Between {rs(min)} and {rs(max)}.</span>}
          </div>
          <input type="range" aria-label="Selling price" min={min} max={max} step={50} value={Math.min(max, Math.max(min, n || min))} onChange={(e) => { setV(e.target.value); setErr(""); }} className="pe-range" />
          <div className="ap-profit" aria-live="polite">
            <span className="s-label">Your profit per sale</span>
            <b>{prof ? `${rs(prof)} · ${Math.round((prof / n) * 100)}%` : "—"}</b>
          </div>
          {prices[p.slug] !== undefined && prices[p.slug] !== p.price && (
            <button type="button" className="d-link-btn" onClick={() => { setV(String(p.price)); setErr(""); }}>Reset to the catalogue price ({rs(p.price)})</button>
          )}
        </div>
        <div className="s-sum" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".6rem" }}>
          <button className="s-btn s-btn--line s-btn--sm" type="button" onClick={onClose}>Cancel</button>
          <button className="s-btn s-btn--ink s-btn--sm" type="submit"><Icon id="check" size={15} /> Save price</button>
        </div>
      </form>
    </dialog>
  );
}
