"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icons";
import { DELIVERY_FEE, STATUS, bySlug, fmtDate, fmtTime, orderProfit, orderTotal, rs, type Order, type OrderStatus } from "@/store/data";

const FLOW: OrderStatus[] = ["pending", "courier", "delivered"];

export function Pill({ s }: { s: OrderStatus }) {
  return <span className={`d-pill d-pill--${s}`}>{STATUS[s].label}</span>;
}

/** Order details in a native <dialog>: focus trap, Escape and backdrop for free. */
export default function OrderDrawer({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (order && !d.open) d.showModal();
    if (!order && d.open) d.close();
  }, [order]);

  const step = order ? (order.status === "returned" ? 1 : FLOW.indexOf(order.status)) : 0;

  return (
    <dialog ref={ref} className="d-dialog" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="od-title">
      {order && (
        <div className="d-dialog__in">
          <div className="s-drawer__head">
            <div>
              <p className="s-label">{fmtDate(order.date)} · {fmtTime(order.date)}</p>
              <h2 id="od-title" className="mono" style={{ fontWeight: 600 }}>{order.id}</h2>
            </div>
            <button className="s-iconbtn" type="button" onClick={onClose} aria-label="Close order details"><Icon id="arrowLeft" size={18} /></button>
          </div>
          <div className="d-dialog__body">
            <Pill s={order.status} />
            <ol className="d-timeline" style={{ marginTop: "1.2rem" }}>
              {FLOW.map((s, i) => (
                <li key={s} data-on={order.status !== "returned" ? i <= step : i <= 1}>
                  <span className="dot"><Icon id={i <= step ? "check" : "clock"} size={13} /></span>
                  <div><b>{STATUS[s].label}</b><span>{STATUS[s].note}</span></div>
                </li>
              ))}
              {order.status === "returned" && (
                <li data-on="true">
                  <span className="dot" style={{ background: "var(--bad)", borderColor: "var(--bad)" }}><Icon id="undo" size={13} /></span>
                  <div><b>Returned</b><span>{STATUS.returned.note}</span></div>
                </li>
              )}
            </ol>

            <dl className="d-kv">
              <div><dt>Customer</dt><dd>{order.customer.name}</dd></div>
              <div><dt>City</dt><dd>{order.customer.city}</dd></div>
              <div><dt>Courier</dt><dd>{order.courier ?? "Assigned when packed"}</dd></div>
              <div><dt>Tracking ID</dt><dd className="mono">{order.tracking ?? "Not yet"}</dd></div>
              <div><dt>Payment</dt><dd>Cash on delivery · {order.paid ? "Paid" : "Not yet paid"}</dd></div>
            </dl>

            <ul style={{ borderTop: "1px solid var(--rule)" }}>
              {order.items.map((it) => {
                const p = bySlug(it.slug)!;
                return (
                  <li key={it.slug} className="s-receipt__line" style={{ ["--tint" as string]: p.tint }}>
                    <img src={`${p.img}-sm.webp`} alt="" width={52} height={52} />
                    <div><b style={{ display: "block", color: "var(--ink)", lineHeight: 1.3, fontSize: ".9rem" }}>{p.name}</b><span className="mono" style={{ color: "var(--muted)", fontSize: ".8rem" }}>{it.qty} × {rs(it.price)}</span></div>
                    <span className="mono">{rs(it.price * it.qty)}</span>
                  </li>
                );
              })}
            </ul>
            <dl className="d-kv">
              <div><dt>Products</dt><dd className="mono">{rs(orderTotal(order))}</dd></div>
              <div><dt>Delivery</dt><dd className="mono">{rs(DELIVERY_FEE)}</dd></div>
              <div><dt>Customer pays</dt><dd className="mono">{rs(orderTotal(order) + DELIVERY_FEE)}</dd></div>
              <div><dt>Your profit</dt><dd className="mono" style={{ color: order.status === "returned" ? "var(--muted)" : "var(--good)" }}>{order.status === "returned" ? `${rs(0)} (returned)` : rs(orderProfit(order))}</dd></div>
            </dl>
          </div>
          <div className="s-sum" style={{ gridTemplateColumns: "1fr 1fr", display: "grid" }}>
            <Link className="s-btn s-btn--ink s-btn--sm" href={`/seller/invoice/${order.id}`}><Icon id="printer" size={16} /> Invoice</Link>
            <a className="s-btn s-btn--line s-btn--sm" href={`https://wa.me/?text=${encodeURIComponent(`Order ${order.id}: ${STATUS[order.status].label}${order.tracking ? `, tracking ${order.tracking}` : ""}`)}`} target="_blank" rel="noopener noreferrer">Send update</a>
          </div>
        </div>
      )}
    </dialog>
  );
}
