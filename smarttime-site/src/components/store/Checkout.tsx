"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icons";
import { rs } from "@/store/item";
import { useStore } from "@/store/state";
import { DISTRICTS } from "@/store/districts";
import { placeOrderAction, quoteCartAction, type CheckoutState } from "@/server/orders/actions";

type F = { customerName: string; customerPhone: string; customerPhone2: string; address: string; city: string; district: string; postalCode: string; deliveryInstructions: string };
const EMPTY: F = { customerName: "", customerPhone: "", customerPhone2: "", address: "", city: "", district: "", postalCode: "", deliveryInstructions: "" };
const PROBLEM: Record<string, string> = { unavailable: "No longer available: remove it to continue.", out_of_stock: "Sold out: remove it to continue.", not_enough: "Fewer left than you asked for." };

/** Same rules as the server (src/server/orders/validation.ts); the server checks again. */
function check(f: F) {
  const e: Partial<Record<keyof F, string>> = {};
  const phone = f.customerPhone.replace(/[\s()-]/g, "").replace(/^\+?94(?=\d{9}$)/, "0");
  if (f.customerName.trim().length < 2) e.customerName = "Enter the name for delivery.";
  if (!/^07\d{8}$/.test(phone)) e.customerPhone = "Enter a Sri Lankan mobile number, e.g. 077 123 4567.";
  if (f.customerPhone2.trim() && !/^0\d{9}$/.test(f.customerPhone2.replace(/[\s()-]/g, "").replace(/^\+?94(?=\d{9}$)/, "0"))) e.customerPhone2 = "Enter a Sri Lankan phone number, or leave it empty.";
  if (f.address.trim().length < 6) e.address = "Enter the house number and street.";
  if (f.city.trim().length < 2) e.city = "Enter the town or city.";
  if (!f.district) e.district = "Choose a district.";
  if (f.postalCode.trim() && !/^\d{5}$/.test(f.postalCode.trim())) e.postalCode = "Postal codes have 5 digits.";
  return e;
}

const newKey = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, "");

/** `deliveryCharge`: rupees per order, as set by Smarttime; null while ordering isn't open. */
export default function Checkout({ deliveryCharge }: { deliveryCharge: number | null }) {
  const { cart, clear, setQty, refresh, ready } = useStore();
  const router = useRouter();
  const [f, setF] = useState<F>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof F, string>>>({});
  const [checked, setChecked] = useState(false);
  const [state, run, pending] = useActionState<CheckoutState, FormData>(placeOrderAction, {});
  // One key per checkout: pressing "Place order" twice, or retrying after a network error, never creates a second order.
  const [key] = useState(newKey);
  const err = { ...errors, ...(state.fields as Partial<Record<keyof F, string>> | undefined) };
  const sub = Math.round(cart.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;
  const blocked = cart.some((l) => l.problem === "unavailable" || l.problem === "out_of_stock");
  const sources = useMemo(() => new Set(cart.map((l) => l.shop ?? "smarttime")).size, [cart]);
  const delivery = (deliveryCharge ?? 0) * sources;
  const total = Math.round((sub + delivery) * 100) / 100;
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  // Current prices and stock from the server when the page opens.
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || asked.current || !cart.length) return;
    asked.current = true;
    quoteCartAction(cart.map((l) => ({ shop: l.shop, variantId: l.variantId, qty: l.qty }))).then((q) => { if (q.length) refresh(q); setChecked(true); });
  }, [ready, cart, refresh]);

  useEffect(() => { if (state.cart) refresh(state.cart); }, [state.cart, refresh]);
  useEffect(() => {
    if (state.done && state.next) { clear(); router.replace(state.next); }
  }, [state, clear, router]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const er = check(f);
    setErrors(er);
    if (Object.keys(er).length) { document.getElementById(`co-${Object.keys(er)[0]}`)?.focus(); return; }
    const fd = new FormData(e.currentTarget);
    fd.set("lines", JSON.stringify(cart.map((l) => ({ shop: l.shop, variantId: l.variantId, qty: l.qty, price: l.price }))));
    fd.set("idempotencyKey", key);
    startTransition(() => run(fd));
  };

  if (state.done) {
    return <div className="s-wrap"><div className="s-done"><div className="s-done__icon"><Icon id="check" size={34} /></div><h1>Order placed</h1><p>Opening your order…</p></div></div>;
  }

  if (ready && cart.length === 0) {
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

  const field = (k: keyof F, label: React.ReactNode, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="s-field">
      <label htmlFor={`co-${k}`}>{label}</label>
      <input id={`co-${k}`} name={k} value={f[k]} onChange={set(k)} aria-invalid={!!err[k]} aria-describedby={err[k] ? `co-${k}-e` : undefined} {...props} />
      {err[k] && <span id={`co-${k}-e`} className="s-field__err">{err[k]}</span>}
    </div>
  );
  const opt = <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span>;

  return (
    <div className="s-wrap s-checkout">
      <form className="s-form" onSubmit={submit} noValidate aria-busy={pending}>
        <h1>Checkout</h1>
        {deliveryCharge === null && <div className="s-note" role="status"><Icon id="shield" size={18} /><span>Ordering isn&apos;t open yet. You can look around; please come back soon to place your order.</span></div>}
        {state.error && <div className="s-note s-note--bad" role="alert"><Icon id="shield" size={18} /><span>{state.error}</span></div>}

        <p className="s-step"><span>1</span> Delivery details</p>
        {field("customerName", "Full name", { autoComplete: "name" })}
        <div className="s-row2">
          {field("customerPhone", "Mobile number", { autoComplete: "tel", inputMode: "tel", placeholder: "07X XXX XXXX" })}
          {field("customerPhone2", <>Another number {opt}</>, { inputMode: "tel" })}
        </div>
        {field("address", "Address", { autoComplete: "street-address", placeholder: "House number, street" })}
        <div className="s-row2">
          {field("city", "Town / city", { autoComplete: "address-level2" })}
          <div className="s-field">
            <label htmlFor="co-district">District</label>
            <select id="co-district" name="district" value={f.district} onChange={set("district")} aria-invalid={!!err.district} aria-describedby={err.district ? "co-district-e" : undefined}>
              <option value="">Choose…</option>
              {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
            </select>
            {err.district && <span id="co-district-e" className="s-field__err">{err.district}</span>}
          </div>
        </div>
        {field("postalCode", <>Postal code {opt}</>, { autoComplete: "postal-code", inputMode: "numeric", maxLength: 5 })}
        <div className="s-field">
          <label htmlFor="co-deliveryInstructions">Note for the courier {opt}</label>
          <textarea id="co-deliveryInstructions" name="deliveryInstructions" value={f.deliveryInstructions} onChange={set("deliveryInstructions")} maxLength={300} placeholder="Landmark, best time to call…" />
          {err.deliveryInstructions && <span className="s-field__err">{err.deliveryInstructions}</span>}
        </div>

        <p className="s-step"><span>2</span> Payment</p>
        <label className="s-radio">
          <input type="radio" name="pay" value="cod" defaultChecked />
          <span><b>Cash on delivery</b><br /><span style={{ fontSize: ".85rem", color: "var(--muted)" }}>Pay the courier when your order arrives. Card and bank transfer aren&apos;t available yet.</span></span>
        </label>

        <p className="s-fine">{sources > 1 ? `Your cart has products from ${sources} shops, so this places ${sources} orders. ` : ""}The reseller may call you to confirm before sending your order. We use your details only to deliver it.</p>
        <button className="s-btn s-btn--ink s-btn--block" type="submit" disabled={pending || blocked || !ready || deliveryCharge === null} style={{ marginTop: ".6rem", height: 56 }}>
          {pending ? "Placing your order…" : `Place order · ${rs(total)}`}
        </button>
      </form>

      <aside className="s-receipt" aria-label="Order summary">
        <div className="s-receipt__head"><b>Order summary</b><span className="s-label">{cart.reduce((s, l) => s + l.qty, 0)} items</span></div>
        <ul className="s-receipt__lines">
          {cart.map((l) => (
            <li key={l.key} className="s-receipt__line" style={{ ["--tint" as string]: l.tint }} data-problem={l.problem ?? undefined}>
              {l.img ? <img src={l.img} alt="" width={52} height={52} /> : <span className="s-noimg" style={{ width: 52, height: 52 }} />}
              <div>
                <b style={{ display: "block", color: "var(--ink)", lineHeight: 1.3 }}>{l.name}{l.option && <span style={{ fontWeight: 400 }}> · {l.option}</span>}</b>
                <span className="mono" style={{ color: "var(--muted)", fontSize: ".8rem" }}>{l.qty} × {rs(l.price)}</span>
                {l.problem && <span className="s-field__err" style={{ display: "block" }}>{PROBLEM[l.problem] ?? "Check this item."}</span>}
                <button type="button" onClick={() => setQty(l.key, 0)} style={{ display: "block", fontSize: ".75rem", color: "var(--muted)", textDecoration: "underline", marginTop: ".2rem" }}>Remove</button>
              </div>
              <span className="mono">{rs(Math.round(l.price * l.qty * 100) / 100)}</span>
            </li>
          ))}
        </ul>
        <div className="s-sum">
          <div><span>Subtotal</span><span className="mono">{rs(sub)}</span></div>
          <div><span>Delivery</span><span className="mono">{deliveryCharge === null ? "—" : delivery === 0 ? "No charge" : rs(delivery)}</span></div>
          <div className="total"><span>Pay on delivery</span><span className="mono">{rs(total)}</span></div>
        </div>
        {checked && <p className="s-fine" style={{ marginTop: ".8rem" }}><Icon id="check" size={13} /> Prices and stock checked just now.</p>}
      </aside>
    </div>
  );
}
