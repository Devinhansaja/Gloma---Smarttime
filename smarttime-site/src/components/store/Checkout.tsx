"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { DELIVERY_FEE, bySlug, rs } from "@/store/data";
import { useStore } from "@/store/state";

const DISTRICTS = ["Ampara", "Anuradhapura", "Badulla", "Batticaloa", "Colombo", "Galle", "Gampaha", "Hambantota", "Jaffna", "Kalutara", "Kandy", "Kegalle", "Kilinochchi", "Kurunegala", "Mannar", "Matale", "Matara", "Monaragala", "Mullaitivu", "Nuwara Eliya", "Polonnaruwa", "Puttalam", "Ratnapura", "Trincomalee", "Vavuniya"];

type F = { name: string; phone: string; address: string; city: string; district: string; note: string };
const EMPTY: F = { name: "", phone: "", address: "", city: "", district: "", note: "" };

function check(f: F) {
  const e: Partial<Record<keyof F, string>> = {};
  if (f.name.trim().length < 2) e.name = "Enter the name for delivery.";
  if (!/^(?:\+94|0)7\d{8}$/.test(f.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a Sri Lankan mobile number, e.g. 07X XXX XXXX.";
  if (f.address.trim().length < 6) e.address = "Enter the house number and street.";
  if (f.city.trim().length < 2) e.city = "Enter the town or city.";
  if (!f.district) e.district = "Choose a district.";
  return e;
}

export default function Checkout() {
  const { cart, clear, setQty, ready } = useStore();
  const [f, setF] = useState<F>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof F, string>>>({});
  const [done, setDone] = useState<{ no: string; total: number } | null>(null);
  const lines = cart.map((l) => ({ ...l, p: bySlug(l.slug)! })).filter((l) => l.p);
  const sub = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er = check(f);
    setErrors(er);
    if (Object.keys(er).length) {
      document.getElementById(`co-${Object.keys(er)[0]}`)?.focus();
      return;
    }
    setDone({ no: `PREVIEW-${Math.floor(1000 + Math.random() * 9000)}`, total: sub + DELIVERY_FEE });
    clear();
    window.scrollTo({ top: 0 });
  };

  if (done) {
    return (
      <div className="s-wrap">
        <div className="s-done">
          <div className="s-done__icon"><Icon id="check" size={34} /></div>
          <p className="s-label">{done.no}</p>
          <h1>That is how checkout will feel</h1>
          <p>Total {rs(done.total)}, paid in cash on delivery.</p>
          <div className="s-note"><Icon id="shield" size={18} /><span><b>Preview only.</b> This checkout is not connected to a store yet, so no order was created and your details were not sent anywhere. They were cleared from this page.</span></div>
          <div style={{ display: "flex", gap: ".6rem", justifyContent: "center", marginTop: "1.6rem", flexWrap: "wrap" }}>
            <Link className="s-btn s-btn--ink" href="/shop">Keep browsing</Link>
            <Link className="s-btn s-btn--line" href="/seller/orders">See the seller side</Link>
          </div>
        </div>
      </div>
    );
  }

  if (ready && lines.length === 0) {
    return (
      <div className="s-wrap">
        <div className="s-done">
          <div className="s-done__icon" style={{ background: "var(--paper-2)", color: "var(--ink)" }}><Icon id="bag" size={30} /></div>
          <h1>Your cart is empty</h1>
          <p>Add a product or two, then come back to check out.</p>
          <Link className="s-btn s-btn--ink" href="/shop" style={{ marginTop: "1.6rem" }}>Browse the catalogue</Link>
        </div>
      </div>
    );
  }

  const field = (k: keyof F, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="s-field">
      <label htmlFor={`co-${k}`}>{label}</label>
      <input id={`co-${k}`} value={f[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `co-${k}-e` : undefined} {...props} />
      {errors[k] && <span id={`co-${k}-e`} className="s-field__err">{errors[k]}</span>}
    </div>
  );

  return (
    <div className="s-wrap s-checkout">
      <form className="s-form" onSubmit={submit} noValidate>
        <h1>Checkout</h1>
        <div className="s-note"><Icon id="shield" size={18} /><span><b>Preview:</b> this form does not send anything yet. It shows how the new checkout will work.</span></div>

        <p className="s-step"><span>1</span> Delivery details</p>
        {field("name", "Full name", { autoComplete: "name" })}
        {field("phone", "Mobile number", { autoComplete: "tel", inputMode: "tel", placeholder: "07X XXX XXXX" })}
        {field("address", "Address", { autoComplete: "street-address", placeholder: "House number, street" })}
        <div className="s-row2">
          {field("city", "Town / city", { autoComplete: "address-level2" })}
          <div className="s-field">
            <label htmlFor="co-district">District</label>
            <select id="co-district" value={f.district} onChange={set("district")} aria-invalid={!!errors.district} aria-describedby={errors.district ? "co-district-e" : undefined}>
              <option value="">Choose…</option>
              {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
            </select>
            {errors.district && <span id="co-district-e" className="s-field__err">{errors.district}</span>}
          </div>
        </div>
        <div className="s-field">
          <label htmlFor="co-note">Note for the courier <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label>
          <textarea id="co-note" value={f.note} onChange={set("note")} placeholder="Landmark, best time to call…" />
        </div>

        <p className="s-step"><span>2</span> Payment</p>
        <label className="s-radio">
          <input type="radio" name="pay" defaultChecked />
          <span><b>Cash on delivery</b><br /><span style={{ fontSize: ".85rem", color: "var(--muted)" }}>Pay the courier when your order arrives.</span></span>
        </label>

        <button className="s-btn s-btn--ink s-btn--block" type="submit" style={{ marginTop: ".6rem", height: 56 }}>
          Place order · {rs(sub + DELIVERY_FEE)}
        </button>
      </form>

      <aside className="s-receipt" aria-label="Order summary">
        <div className="s-receipt__head"><b>Order summary</b><span className="s-label">{lines.reduce((s, l) => s + l.qty, 0)} items</span></div>
        <ul className="s-receipt__lines">
          {lines.map(({ p, qty }) => (
            <li key={p.slug} className="s-receipt__line" style={{ ["--tint" as string]: p.tint }}>
              <img src={`${p.img}-sm.webp`} alt="" width={52} height={52} />
              <div>
                <b style={{ display: "block", color: "var(--ink)", lineHeight: 1.3 }}>{p.name}</b>
                <span className="mono" style={{ color: "var(--muted)", fontSize: ".8rem" }}>{qty} × {rs(p.price)}</span>
                <button type="button" onClick={() => setQty(p.slug, 0)} style={{ display: "block", fontSize: ".75rem", color: "var(--muted)", textDecoration: "underline", marginTop: ".2rem" }}>Remove</button>
              </div>
              <span className="mono">{rs(p.price * qty)}</span>
            </li>
          ))}
        </ul>
        <div className="s-sum">
          <div><span>Subtotal</span><span className="mono">{rs(sub)}</span></div>
          <div><span>Delivery</span><span className="mono">{rs(DELIVERY_FEE)}</span></div>
          <div className="total"><span>Total (cash on delivery)</span><span className="mono">{rs(sub + DELIVERY_FEE)}</span></div>
        </div>
      </aside>
    </div>
  );
}
