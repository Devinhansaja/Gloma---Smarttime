"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm, FieldError, useFormResult } from "@/components/admin/ActionForm";
import { Icon } from "@/components/ui/Icons";
import { addListingAction, updateListingAction } from "@/server/marketplace/actions";
import { rs } from "@/store/item";

export type DialogVariant = { id: string; label: string; smart: number; lowest: number; recommended: number | null; stock: number; price: number | null };
export type DialogProduct = { id: string; name: string; thumb: string; supplierDescription: string; variants: DialogVariant[] };

/** Closes the dialog once the action succeeds (the page behind it has been refreshed by then). */
function CloseOnDone({ close }: { close: () => void }) {
  const s = useFormResult();
  useEffect(() => { if (s.done && !s.error) { const t = window.setTimeout(close, 900); return () => window.clearTimeout(t); } }, [s, close]);
  return null;
}

/**
 * Add a product to the shop, or edit a listing: one selling price per option, live profit per sale.
 * The figures here are for guidance; the server checks every price again (never below the lowest allowed).
 */
export default function ListingDialog({ mode, shopId, handle, product, listing, label, round }: {
  mode: "add" | "edit"; shopId: string; handle: string; product: DialogProduct;
  listing?: { id: string; title: string | null; description: string | null; featured: boolean };
  label?: string;
  round?: boolean; // a round cart button (reseller product cards)
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = () => Object.fromEntries(product.variants.map((v) => [v.id, String(v.price ?? v.recommended ?? v.lowest)]));
  const [prices, setPrices] = useState<Record<string, string>>(start);
  const open = () => { setPrices(start()); ref.current?.showModal(); };
  const close = () => ref.current?.close();
  const t = mode === "add" ? `Add ${product.name} to your shop` : `Edit ${product.name}`;

  return (
    <>
      {round ? (
        <button type="button" className="lp-cartbtn" onClick={open} aria-label={t} title={t}><Icon id="cartPlus" size={22} /></button>
      ) : (
        <button type="button" className={`s-btn s-btn--sm ${mode === "add" ? "s-btn--ink" : "s-btn--line d-edit"}`} onClick={open} aria-label={t}>
          <Icon id={mode === "add" ? "plus" : "sliders"} size={15} /> {label ?? (mode === "add" ? "Add" : "Edit")}
        </button>
      )}
      <dialog ref={ref} className="d-dialog" aria-label={t} onClick={(e) => { if (e.target === ref.current) close(); }}>
        <ActionForm action={mode === "add" ? addListingAction : updateListingAction} className="d-dialog__in">
          <CloseOnDone close={close} />
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="handle" value={handle} />
          <input type="hidden" name="productId" value={product.id} />
          {listing && <input type="hidden" name="listingId" value={listing.id} />}
          <input type="hidden" name="prices" value={JSON.stringify(product.variants.map((v) => ({ variantId: v.id, price: prices[v.id] ?? "" })))} />
          <div className="s-drawer__head">
            <div>
              <p className="s-label">{mode === "add" ? "Add to my shop" : "My shop"}</p>
              <h2 style={{ fontWeight: 600 }}>{mode === "add" ? "Set your prices" : "Edit product"}</h2>
            </div>
            <button className="s-iconbtn" type="button" onClick={close} aria-label="Close"><Icon id="arrowLeft" size={18} /></button>
          </div>
          <div className="d-dialog__body" style={{ display: "grid", gap: "1rem", alignContent: "start" }}>
            <div className="pe-item">
              {product.thumb ? <img src={product.thumb} alt="" width={64} height={64} /> : <span className="p-thumb" />}
              <div><b>{product.name}</b><span className="mono">{product.variants.length} option{product.variants.length === 1 ? "" : "s"}</span></div>
            </div>
            {product.variants.map((v, i) => {
              const n = Number(prices[v.id]);
              const ok = Number.isFinite(n) && n > 0;
              const prof = ok ? n - v.smart : null;
              return (
                <fieldset key={v.id} className="lp-var">
                  <legend>{v.label}<span className="mono"> · {v.stock > 0 ? `${v.stock} in stock` : "out of stock"}</span></legend>
                  <dl className="lp-facts">
                    <div><dt>Company price</dt><dd className="mono">{rs(v.smart)}</dd></div>
                    <div><dt>Lowest allowed</dt><dd className="mono">{rs(v.lowest)}</dd></div>
                    <div><dt>Suggested retail</dt><dd className="mono">{v.recommended !== null ? rs(v.recommended) : "—"}</dd></div>
                  </dl>
                  <div className="s-field">
                    <label htmlFor={`lp-${product.id}-${i}`}>Your selling price (Rs)</label>
                    <input id={`lp-${product.id}-${i}`} inputMode="decimal" value={prices[v.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [v.id]: e.target.value }))}
                      aria-invalid={ok && n < v.lowest} />
                    {ok && n < v.lowest && <span className="s-field__err">Below the lowest allowed price ({rs(v.lowest)}).</span>}
                  </div>
                  <p className="lp-profit" aria-live="polite">
                    Your margin per sale: <b className="mono">{prof !== null && prof >= 0 ? `${rs(Math.round(prof * 100) / 100)} · ${Math.round((prof / n) * 100)}%` : "—"}</b>
                    <small>Before delivery and other fees.</small>
                  </p>
                </fieldset>
              );
            })}
            <FieldError name="prices" />
            {mode === "edit" && listing && (
              <>
                <div className="s-field">
                  <label htmlFor={`lt-${listing.id}`}>Title in your shop <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label>
                  <input id={`lt-${listing.id}`} name="title" defaultValue={listing.title ?? ""} maxLength={160} placeholder={product.name} />
                </div>
                <div className="s-field">
                  <label htmlFor={`ld-${listing.id}`}>Your description <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional; empty uses the supplier&apos;s)</span></label>
                  <textarea id={`ld-${listing.id}`} name="description" rows={6} defaultValue={listing.description ?? ""} maxLength={5000} placeholder={product.supplierDescription.slice(0, 300)} />
                </div>
                <label className="lp-check"><input type="checkbox" name="featured" defaultChecked={listing.featured} /> Feature at the top of my shop</label>
              </>
            )}
          </div>
          <div className="s-sum" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: ".6rem" }}>
            <button className="s-btn s-btn--line s-btn--sm" type="button" onClick={close}>Cancel</button>
            <button className="s-btn s-btn--ink s-btn--sm" type="submit"><Icon id="check" size={15} /> {mode === "add" ? "Add to my shop" : "Save"}</button>
          </div>
        </ActionForm>
      </dialog>
    </>
  );
}
