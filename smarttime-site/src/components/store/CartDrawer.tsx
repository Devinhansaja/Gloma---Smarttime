"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icons";
import { rs } from "@/store/item";
import { useStore } from "@/store/state";

export default function CartDrawer() {
  const { cart, drawer, setDrawer, setQty, remove } = useStore();
  const panel = useRef<HTMLElement>(null);
  const lines = cart;
  const sub = Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;

  useEffect(() => {
    if (!drawer) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus(); };
  }, [drawer, setDrawer]);

  return (
    <>
      <div className="s-scrim" data-open={drawer} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside ref={panel} className="s-drawer" data-open={drawer} role="dialog" aria-modal="true" aria-label="Cart" inert={!drawer}>
        <div className="s-drawer__head">
          <h2>Your cart <span className="mono" style={{ color: "var(--muted)", fontSize: ".9rem" }}>({lines.reduce((s, l) => s + l.qty, 0)})</span></h2>
          <button className="s-iconbtn" type="button" onClick={() => setDrawer(false)} aria-label="Close cart"><Icon id="arrowLeft" size={18} /></button>
        </div>
        <div className="s-drawer__body">
          {lines.length === 0 ? (
            <div className="s-empty" style={{ marginTop: "1rem" }}>
              <h2>Your cart is empty</h2>
              <p>Browse the catalogue and tap the bag on any product.</p>
              <Link className="s-btn s-btn--ink s-btn--sm" href="/shop" onClick={() => setDrawer(false)} style={{ marginTop: "1.2rem" }}>Browse the catalogue</Link>
            </div>
          ) : (
            <ul>
              {lines.map((l) => (
                <li key={l.key} className="s-line" style={{ ["--tint" as string]: l.tint }}>
                  {l.img ? <img src={l.img} alt="" width={76} height={92} /> : <span className="s-noimg" style={{ width: 76, height: 92 }} />}
                  <div>
                    <Link className="s-line__name" href={l.href} onClick={() => setDrawer(false)}>{l.name}</Link>
                    {(l.option || l.shop) && <span className="s-line__meta">{[l.option, l.shop && `from /s/${l.shop}`].filter(Boolean).join(" · ")}</span>}
                    <div className="s-line__row">
                      <div className="s-qty s-qty--sm">
                        <button type="button" onClick={() => setQty(l.key, l.qty - 1)} aria-label={`One less ${l.name}`}><Icon id="minus" size={14} /></button>
                        <output aria-live="polite">{l.qty}</output>
                        <button type="button" onClick={() => setQty(l.key, l.qty + 1)} aria-label={`One more ${l.name}`}><Icon id="plus" size={14} /></button>
                      </div>
                      <b className="mono">{rs(Math.round(l.price * l.qty * 100) / 100)}</b>
                    </div>
                    <button className="s-line__rm" type="button" onClick={() => remove(l.key)}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {lines.length > 0 && (
          <div className="s-sum">
            <div><span>Subtotal</span><span className="mono">{rs(sub)}</span></div>
            <div><span>Delivery (cash on delivery)</span><span>Calculated when you order</span></div>
            <Link className="s-btn s-btn--ink s-btn--block" href="/checkout" onClick={() => setDrawer(false)} style={{ marginTop: ".6rem" }}>
              Checkout <Icon id="check" size={16} />
            </Link>
          </div>
        )}
      </aside>
    </>
  );
}
