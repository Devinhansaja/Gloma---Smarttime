"use client";

import Link from "next/link";
import { useState } from "react";
import ProfitChart from "./ProfitChart";
import { useSellerAccount } from "./SellerShell";
import OrderDrawer, { Pill } from "./OrderDrawer";
import { Icon } from "@/components/ui/Icons";
import { ORDERS, PAYOUTS, PRODUCTS, SAMPLE_TODAY, SELLER, STATUS, WEEKLY_PROFIT, fmtDate, fmtMonth, orderProfit, orderTotal, rs, type Order, type OrderStatus } from "@/store/data";
import { useStore } from "@/store/state";

const daysAgo = (iso: string) => (Date.parse(SAMPLE_TODAY) - Date.parse(iso.slice(0, 10))) / 864e5;

export default function Overview() {
  const account = useSellerAccount();
  const { mine } = useStore();
  const [open, setOpen] = useState<Order | null>(null);
  const last30 = ORDERS.filter((o) => daysAgo(o.date) <= 30 && o.status !== "returned");
  const earned = last30.reduce((s, o) => s + orderProfit(o), 0);
  const openOrders = ORDERS.filter((o) => o.status === "pending" || o.status === "courier").length;
  const delivered = ORDERS.filter((o) => o.status === "delivered").length;
  const settled = ORDERS.filter((o) => o.status === "delivered" || o.status === "returned").length;
  const next = PAYOUTS.find((p) => p.status === "scheduled");
  const thisWeek = WEEKLY_PROFIT[WEEKLY_PROFIT.length - 1].v, prevWeek = WEEKLY_PROFIT[WEEKLY_PROFIT.length - 2].v;
  const change = Math.round(((thisWeek - prevWeek) / prevWeek) * 100);
  const counts = (Object.keys(STATUS) as OrderStatus[]).map((s) => [s, ORDERS.filter((o) => o.status === s).length] as const);
  const best = PRODUCTS.filter((p) => mine.includes(p.slug)).map((p) => ({ p, sold: ORDERS.filter((o) => o.status !== "returned").reduce((n, o) => n + (o.items.find((i) => i.slug === p.slug)?.qty ?? 0), 0) }))
    .sort((a, b) => b.sold * (b.p.price - b.p.smart) - a.sold * (a.p.price - a.p.smart)).slice(0, 4);

  return (
    <>
      <div className="d-top">
        <div>
          <p className="s-label">{fmtDate(SAMPLE_TODAY)} 2026 · {account?.shop?.name ?? SELLER.shop}</p>
          <h1>Ayubowan, {account?.name.split(" ")[0] ?? SELLER.name}.</h1>
          <p>{openOrders} orders are on their way. Here is your shop at a glance.</p>
        </div>
        <div className="d-actions">
          <Link className="s-btn s-btn--line s-btn--sm" href="/seller/shop"><Icon id="share" size={16} /> Share my shop</Link>
          <Link className="s-btn s-btn--ink s-btn--sm" href="/seller/products?tab=catalogue"><Icon id="plus" size={16} /> Add products</Link>
        </div>
      </div>

      <section className="d-ledger" aria-label="Key figures">
        <div><span className="s-label">Profit · last 30 days</span><b>{rs(earned)}</b><small><span className="up">{change >= 0 ? "▲" : "▼"} {Math.abs(change)}%</span> vs previous week</small></div>
        <div><span className="s-label">Open orders</span><b>{openOrders}</b><small>Pending or with the courier</small></div>
        <div><span className="s-label">Delivered</span><b>{delivered}</b><small>{Math.round((delivered / settled) * 100)}% of settled orders</small></div>
        <div><span className="s-label">Next payout</span><b>{next ? rs(next.amount) : "–"}</b><small>{next ? `For ${fmtMonth(next.month)}, on ${fmtDate(next.date!)}` : "Nothing scheduled"}</small></div>
      </section>

      <div className="d-grid">
        <section className="d-card d-span-8" aria-labelledby="ch-title">
          <div className="d-card__head">
            <div><h2 id="ch-title">Weekly profit</h2><p style={{ fontSize: ".82rem", color: "var(--muted)" }}>Last 8 weeks, sample figures</p></div>
            <span className="mono" style={{ fontSize: ".85rem", color: "var(--muted)" }}>Total {rs(WEEKLY_PROFIT.reduce((s, d) => s + d.v, 0))}</span>
          </div>
          <ProfitChart data={WEEKLY_PROFIT} title="Weekly profit, last 8 weeks" />
        </section>

        <section className="d-card d-span-4" aria-labelledby="pipe-title">
          <div className="d-card__head"><h2 id="pipe-title">Order pipeline</h2><Link href="/seller/orders">Open board</Link></div>
          <div className="d-pipe">
            {counts.map(([s, n]) => (
              <Link key={s} href={`/seller/orders#${s}`}><Pill s={s} /><b>{n}</b></Link>
            ))}
          </div>
          {next && (
            <div className="d-stub" style={{ marginTop: "1rem" }}>
              <div className="d-stub__top"><span className="s-label">Next payout · {fmtMonth(next.month)}</span><b>{rs(next.amount)}</b></div>
              <div className="d-stub__cut" />
              <div className="d-stub__bot"><div><span>Pay date</span><b>{fmtDate(next.date!)}</b></div><div><span>Status</span><b>Scheduled</b></div></div>
            </div>
          )}
        </section>

        <section className="d-card d-span-6" aria-labelledby="rec-title">
          <div className="d-card__head"><h2 id="rec-title">Recent orders</h2><Link href="/seller/orders">All orders</Link></div>
          <ul className="d-rows">
            {ORDERS.slice(0, 5).map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => setOpen(o)} aria-label={`Open order ${o.id}`}>
                  <span><span className="who">{o.customer.name}</span><br /><span className="sub mono">{o.id} · {o.customer.city} · {fmtDate(o.date)}</span></span>
                  <span style={{ display: "grid", justifyItems: "end", gap: ".25rem" }}><Pill s={o.status} /><span className="amt">{rs(orderTotal(o))}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="d-card d-span-6" aria-labelledby="best-title">
          <div className="d-card__head"><h2 id="best-title">Best earners in your shop</h2><Link href="/seller/products">Manage</Link></div>
          <ul className="d-rows">
            {best.map(({ p, sold }) => (
              <li key={p.slug} style={{ gridTemplateColumns: "48px minmax(0,1fr) auto", alignItems: "center" }}>
                <img src={`${p.img}-sm.webp`} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 12, background: p.tint }} />
                <span><span className="who">{p.name}</span><br /><span className="sub">{sold} sold · {rs(p.price - p.smart)} each</span></span>
                <span className="pr" style={{ fontSize: ".9rem" }}>{rs(sold * (p.price - p.smart))}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <OrderDrawer order={open} onClose={() => setOpen(null)} />
    </>
  );
}
