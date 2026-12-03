"use client";

import { useMemo, useState } from "react";
import OrderDrawer, { Pill } from "./OrderDrawer";
import { Icon } from "@/components/ui/Icons";
import { ORDERS, STATUS, bySlug, fmtDate, orderProfit, orderTotal, rs, type Order, type OrderStatus } from "@/store/data";

export default function OrdersBoard() {
  const [open, setOpen] = useState<Order | null>(null);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? ORDERS.filter((o) => `${o.id} ${o.customer.name} ${o.customer.city} ${o.tracking ?? ""}`.toLowerCase().includes(t)) : ORDERS;
  }, [q]);

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">{ORDERS.length} orders · sample</p>
          <h1>Orders</h1>
          <p>Every order moves from Pending to Courier to Delivered. Tap a card for tracking and the invoice.</p>
        </div>
        <form className="s-search" role="search" onSubmit={(e) => e.preventDefault()} style={{ maxWidth: 340, marginLeft: 0 }}>
          <Icon id="search" size={18} />
          <label className="sr-only" htmlFor="o-q">Search orders</label>
          <input id="o-q" type="search" placeholder="Order ID, customer, city, tracking" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </div>

      <div className="d-board">
        {(Object.keys(STATUS) as OrderStatus[]).map((s) => {
          const col = list.filter((o) => o.status === s);
          return (
            <section key={s} id={s} className="d-col" aria-labelledby={`col-${s}`}>
              <div className="d-col__head">
                <h2 id={`col-${s}`} style={{ fontSize: "1rem" }}><Pill s={s} /></h2>
                <span className="mono">{col.length}</span>
              </div>
              {col.length === 0 ? (
                <p style={{ fontSize: ".85rem", color: "var(--muted)", padding: ".4rem" }}>No orders here.</p>
              ) : (
                <ol>
                  {col.map((o) => (
                    <li key={o.id}>
                      <button className="d-ocard" type="button" onClick={() => setOpen(o)} aria-label={`Order ${o.id} from ${o.customer.name}, ${STATUS[o.status].label}`}>
                        <span className="d-ocard__top"><span>{o.id}</span><span>{fmtDate(o.date)}</span></span>
                        <span className="d-ocard__who">{o.customer.name}<span style={{ display: "block", fontWeight: 400, fontSize: ".8rem", color: "var(--muted)" }}>{o.customer.city}{o.tracking ? ` · ${o.tracking}` : ""}</span></span>
                        <span className="d-ocard__thumbs" aria-hidden="true">
                          {o.items.map((i) => { const p = bySlug(i.slug)!; return <img key={i.slug} src={`${p.img}-sm.webp`} alt="" width={34} height={34} style={{ background: p.tint }} />; })}
                        </span>
                        <span className="d-ocard__foot">
                          <span>{rs(orderTotal(o))}</span>
                          <span className="pr">{o.status === "returned" ? "No profit" : `+${rs(orderProfit(o))}`}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
      <OrderDrawer order={open} onClose={() => setOpen(null)} />
    </>
  );
}
