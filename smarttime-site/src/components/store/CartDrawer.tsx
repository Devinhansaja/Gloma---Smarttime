"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icons";
import { DELIVERY_FEE, bySlug, rs } from "@/store/data";
import { useStore } from "@/store/state";

export default function CartDrawer() {
  const { cart, drawer, setDrawer, setQty, remove } = useStore();
  const panel = useRef<HTMLElement>(null);
  const lines = cart.map((l) => ({ ...l, p: bySlug(l.slug)! })).filter((l) => l.p);
  const sub = lines.reduce((s, l) => s + l.p.price * l.qty, 0);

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
              {lines.map(({ p, qty }) => (
                <li key={p.slug} className="s-line" style={{ ["--tint" as string]: p.tint }}>
                  <img src={`${p.img}-sm.webp`} alt="" width={76} height={92} />
                  <div>
                    <Link className="s-line__name" href={`/shop/${p.slug}`} onClick={() => setDrawer(false)}>{p.name}</Link>
                    <div className="s-line__row">
                      <div className="s-qty s-qty--sm">
                        <button type="button" onClick={() => setQty(p.slug, qty - 1)} aria-label={`One less ${p.name}`}><Icon id="minus" size={14} /></button>
                        <output aria-live="polite">{qty}</output>
                        <button type="button" onClick={() => setQty(p.slug, qty + 1)} aria-label={`One more ${p.name}`}><Icon id="plus" size={14} /></button>
                      </div>
                      <b className="mono">{rs(p.price * qty)}</b>
                    </div>
                    <button className="s-line__rm" type="button" onClick={() => remove(p.slug)}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {lines.length > 0 && (
          <div className="s-sum">
            <div><span>Subtotal</span><span className="mono">{rs(sub)}</span></div>
            <div><span>Delivery (cash on delivery)</span><span className="mono">{rs(DELIVERY_FEE)}</span></div>
            <div className="total"><span>Total</span><span className="mono">{rs(sub + DELIVERY_FEE)}</span></div>
            <Link className="s-btn s-btn--ink s-btn--block" href="/checkout" onClick={() => setDrawer(false)} style={{ marginTop: ".6rem" }}>
              Checkout <Icon id="check" size={16} />
            </Link>
          </div>
        )}
      </aside>
    </>
  );
}
