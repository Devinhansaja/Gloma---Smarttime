import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { AccessDenied, staffCan } from "@/server/auth/rbac";
import { adminOrder } from "@/server/orders/service";
import { CHANNEL_LABEL, type Channel, type GroupStatus, type OrderStatus } from "@/server/orders/machine";
import { formatLkr } from "@/server/lib/money";
import { fmtDateTime, PageHead } from "@/components/admin/ui";
import { GroupPill, OrderPill, paymentLabel } from "@/components/orders/Pills";
import OrderActions from "@/components/orders/OrderActions";
import Events from "@/components/orders/Events";
import ShipmentPanel, { ShipmentSummary, TrackingHistory } from "@/components/orders/Shipment";
import { activeProviders } from "@/server/logistics/service";
import { sandboxCourierEnabled } from "@/server/env";
import { smarttimeStock } from "@/server/warehouse/service";
import type { ParcelChoice } from "@/components/orders/OrderActions";

export const metadata = { title: "Order" };

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requirePermission("orders.read_all", "/admin/orders");
  const actor = actorOf(auth);
  const db = await getDb();
  const d = await adminOrder(db, actor, id).catch((e) => { if (e instanceof AccessDenied) notFound(); throw e; });
  const support = staffCan(actor.grants, "orders.support");
  const couriers = support ? (await activeProviders(db)).map((c) => ({ id: c.id, name: c.name, kind: c.kind })) : [];
  const { order: o, financials: f } = d;
  const status = o.status as OrderStatus;
  const seller = o.shopId !== null;
  // For approval: can Smarttime's warehouse ship each parcel? Only if it has every item of it free.
  const wh = await smarttimeStock(db, d.items.map((i) => i.variantId));
  const approval: ParcelChoice[] = d.groups.map(({ g, supplier }) => {
    const its = d.items.filter((i) => i.groupId === g.id);
    const short = its.filter((i) => { const s = wh.get(i.variantId); return !s || s.onHand - s.reserved < i.qty; });
    return {
      id: g.id, number: g.number, supplier, items: its.map((i) => `${i.qty} × ${i.productName}`).join(", "), warehouseOk: short.length === 0,
      warehouseNote: short.length === 0 ? "Smarttime has all of it in stock." : `Not enough in the Smarttime warehouse: ${short.map((i) => { const s = wh.get(i.variantId); return `${i.productName} (${s ? s.onHand - s.reserved : 0} free, ${i.qty} needed)`; }).join(", ")}.`,
    };
  });
  return (
    <>
      <p style={{ marginBottom: ".8rem" }}><Link href="/admin/orders">← Orders</Link></p>
      <PageHead kicker={`${CHANNEL_LABEL[o.channel as Channel]} · ${fmtDateTime(o.placedAt)}`} title={o.reference}
        lead={<><OrderPill status={status} /> · {paymentLabel(o.paymentStatus)} · sold by {d.shop ? <Link href={`/s/${d.shop.handle}`}>{d.shop.name}</Link> : "Smarttime"}</>} />
      {status === "on_hold" && <div className="o-warn" style={{ marginBottom: "1rem" }}>On hold: {o.holdReason}</div>}
      {status === "cancelled" && <div className="o-warn" style={{ marginBottom: "1rem" }}>Cancelled: {o.cancelReason}</div>}
      <div className="o-grid">
        <div style={{ display: "grid", gap: "1.2rem" }}>
          <section className="o-card" aria-labelledby="i-h">
            <h2 id="i-h">Products</h2>
            <div className="p-scroll" style={{ border: 0 }}><table className="p-table">
              <thead><tr><th>Product</th><th>Parcel</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Company price</th><th className="num">Supplier price</th></tr></thead>
              <tbody>{d.items.map((i) => (
                <tr key={i.id}><td>{i.productName}{i.optionLabel && <span className="o-sub">{i.optionLabel}</span>}<span className="o-sub mono">{i.sku}</span></td>
                  <td>{d.groups.find((g) => g.g.id === i.groupId)?.g.number}</td><td className="num mono">{i.qty}</td>
                  <td className="num mono">{formatLkr(i.unitPriceCents)}</td><td className="num mono">{formatLkr(i.unitSmartCents)}</td><td className="num mono">{formatLkr(i.unitCostCents)}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
          <section className="o-card" aria-labelledby="p-h">
            <h2 id="p-h">Parcels</h2>
            {d.groups.map(({ g, supplier }) => {
              const sh = d.shipments.find((s) => s.groupId === g.id) ?? null;
              return (
              <div key={g.id} style={{ display: "grid", gap: ".7rem", paddingBottom: ".8rem", borderBottom: "1px solid var(--rule)" }}>
              <div className="o-line">
                <span>Parcel {g.number}: {g.source === "smarttime" ? <>Smarttime warehouse <span className="o-sub">({supplier}&apos;s product)</span></> : supplier}<span className="o-sub">Collect {formatLkr(g.codAmountCents)}{g.dueBy ? ` · dispatch by ${fmtDateTime(g.dueBy)}` : ""}{g.source === "smarttime" && g.status !== "pending" ? <> · <Link href={`/admin/warehouse/${g.id}`}>pack it</Link></> : ""}{d.reservations.some((r) => d.items.find((i) => i.id === r.r.orderItemId)?.groupId === g.id) ? ` · from ${[...new Set(d.reservations.filter((r) => d.items.find((i) => i.id === r.r.orderItemId)?.groupId === g.id).map((r) => r.warehouse))].join(", ")}` : ""}</span></span>
                <GroupPill status={g.status} />
              </div>
              {support ? (
                <ShipmentPanel groupId={g.id} groupStatus={g.status} shipment={sh} couriers={couriers} sandbox={sandboxCourierEnabled()}
                  blocked={status === "on_hold" ? "On hold." : status === "cancelled" ? "Cancelled." : null} />
              ) : sh && <><ShipmentSummary s={sh} />{sh.status !== "booked" && <TrackingHistory s={sh} />}</>}
              </div>
              );
            })}
          </section>
          <section className="o-card" aria-labelledby="c-h">
            <h2 id="c-h">Customer</h2>
            <dl className="o-dl">
              <dt>Name</dt><dd>{o.customerName}</dd>
              <dt>Phone</dt><dd>{o.customerPhone}{o.customerPhone2 && ` · ${o.customerPhone2}`}</dd>
              <dt>Address</dt><dd>{o.address}, {o.city}{o.postalCode ? ` ${o.postalCode}` : ""}, {o.district}</dd>
              {o.deliveryInstructions && <><dt>Courier note</dt><dd>{o.deliveryInstructions}</dd></>}
              {o.sellerNote && <><dt>Reseller note</dt><dd>{o.sellerNote}</dd></>}
            </dl>
          </section>
          <section className="o-card" aria-labelledby="e-h"><h2 id="e-h">History</h2><Events events={d.events} /></section>
        </div>
        <div style={{ display: "grid", gap: "1.2rem", alignSelf: "start" }}>
          {support && (
            <section className="o-card" aria-labelledby="a-h"><h2 id="a-h">Actions</h2>
              <OrderActions orderId={o.id} status={status} groups={d.groups.map((g) => g.g.status as GroupStatus)} btn="p-btn p-btn--sm" approval={approval} />
            </section>
          )}
          <section className="o-card" aria-labelledby="m-h">
            <h2 id="m-h">Money (when placed)</h2>
            <div className="o-money">
              <div><span>Sales</span><span className="mono">{formatLkr(f.salesCents)}</span></div>
              <div className="neg"><span>Supplier price</span><span className="mono">{formatLkr(f.supplierCostCents)}</span></div>
              <div><span>Smarttime margin</span><span className="mono">{formatLkr(f.platformMarginCents)}</span></div>
              {!seller && <div><span>Retail margin (Smarttime)</span><span className="mono">{formatLkr(f.retailMarginCents)}</span></div>}
              {seller && <div><span>Reseller gross margin</span><span className="mono">{formatLkr(f.sellerGrossCents)}</span></div>}
              <div className="neg"><span>Delivery cost (estimate)</span><span className="mono">{formatLkr(f.deliveryCostCents)}</span></div>
              <div><span>Delivery charge to customer</span><span className="mono">{formatLkr(f.deliveryChargeCents)}</span></div>
              {seller && <div className="total"><span>Reseller estimated earnings</span><span className="mono">{formatLkr(f.sellerEstimatedCents)}</span></div>}
              <div className={seller ? "" : "total"}><span>Cash on delivery</span><span className="mono">{formatLkr(o.codAmountCents)}</span></div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
