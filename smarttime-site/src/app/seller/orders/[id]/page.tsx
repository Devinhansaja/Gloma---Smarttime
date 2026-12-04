import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icons";
import { GroupPill, OrderPill, paymentLabel } from "@/components/orders/Pills";
import OrderActions from "@/components/orders/OrderActions";
import Events from "@/components/orders/Events";
import { sellerContext } from "@/server/auth/current";
import { AccessDenied } from "@/server/auth/rbac";
import { orderAccessKey, sellerOrder } from "@/server/orders/service";
import { CHANNEL_LABEL, type Channel, type GroupStatus, type OrderStatus } from "@/server/orders/machine";
import { formatLkr } from "@/server/lib/money";
import { appUrl, encryptionKey } from "@/server/env";
import { ShipmentSummary, TrackingHistory } from "@/components/orders/Shipment";

export const metadata: Metadata = { title: "Order" };
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const wa = (phone: string) => `94${phone.slice(1)}`;

export default async function SellerOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { actor, db } = await sellerContext();
  const d = await sellerOrder(db, actor, id).catch((e) => { if (e instanceof AccessDenied) notFound(); throw e; });
  const o = d.order;
  const status = o.status as OrderStatus;
  const link = `${appUrl()}/orders/${orderAccessKey(encryptionKey(), o.idempotencyKey)}`;
  const message = `Hello ${o.customerName.split(" ")[0]}, thank you for your order ${o.reference} from ${d.shop?.name ?? "our shop"}. Total ${formatLkr(o.totalCents)}, cash on delivery. You can see your order here: ${link}`;

  return (
    <>
      <p style={{ marginBottom: ".8rem" }}><Link href="/seller/orders" className="d-link-btn">← All orders</Link></p>
      <div className="d-top">
        <div>
          <p className="s-label">{CHANNEL_LABEL[o.channel as Channel]} · {when(o.placedAt)}</p>
          <h1 className="mono" style={{ letterSpacing: "-.02em" }}>{o.reference}</h1>
          <p><OrderPill status={status} /> <span className="o-sub" style={{ display: "inline", marginLeft: ".4rem" }}>{status === "cancelled" ? `Reason: ${o.cancelReason}` : paymentLabel(o.paymentStatus)}</span></p>
        </div>
      </div>
      {sp.created && <p className="s-ok" role="status" style={{ marginBottom: "1rem" }}>Order created. It is waiting for Smarttime to approve it.</p>}
      {status === "pending_confirmation" && <div className="o-warn" style={{ marginBottom: "1rem" }}>Waiting for Smarttime to approve this order. If anything is wrong (address, phone), cancel it or tell Smarttime.</div>}
      {status === "out_of_stock" && <div className="o-warn" style={{ marginBottom: "1rem" }}>There wasn&apos;t enough stock to approve this order yet. Smarttime will try again when stock arrives; you can cancel it and let the customer know.</div>}
      {status === "on_hold" && <div className="o-warn" style={{ marginBottom: "1rem" }}>On hold: {o.holdReason}</div>}
      {status === "delivery_failed" && <div className="o-warn" style={{ marginBottom: "1rem" }}>The courier couldn&apos;t deliver a parcel. Call {o.customerName} on {o.customerPhone} so they are in when the courier tries again.</div>}
      {status === "returning" && <div className="o-warn" style={{ marginBottom: "1rem" }}>A parcel is going back to the supplier. Returns and refunds are handled with Smarttime for now.</div>}

      <div className="o-grid">
        <div style={{ display: "grid", gap: "1.2rem" }}>
          <section className="o-card" aria-labelledby="items-h">
            <h2 id="items-h">Products</h2>
            <div className="p-scroll" style={{ border: 0 }}>
              <table className="p-table">
                <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Your price</th><th className="num">Company price</th><th className="num">Margin</th></tr></thead>
                <tbody>{d.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}{i.option && <span className="o-sub">{i.option}</span>}<span className="o-sub mono">{i.sku}</span></td>
                    <td className="num mono">{i.qty}</td>
                    <td className="num mono">{formatLkr(i.unitPriceCents)}</td>
                    <td className="num mono">{formatLkr(i.unitSmartCents)}</td>
                    <td className="num mono">{formatLkr((i.unitPriceCents - i.unitSmartCents) * i.qty)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          <section className="o-card" aria-labelledby="cust-h">
            <h2 id="cust-h">Customer and delivery</h2>
            <dl className="o-dl">
              <dt>Name</dt><dd>{o.customerName}</dd>
              <dt>Mobile</dt><dd><a href={`tel:${o.customerPhone}`}>{o.customerPhone}</a>{o.customerPhone2 && <> · <a href={`tel:${o.customerPhone2}`}>{o.customerPhone2}</a></>}</dd>
              <dt>Address</dt><dd>{o.address}, {o.city}{o.postalCode ? ` ${o.postalCode}` : ""}, {o.district}</dd>
              {o.deliveryInstructions && <><dt>Courier note</dt><dd>{o.deliveryInstructions}</dd></>}
              {o.sellerNote && <><dt>Your note</dt><dd>{o.sellerNote}</dd></>}
            </dl>
            {status !== "cancelled" && (
              <div className="o-acts">
                <a className="s-btn s-btn--sm s-wa" href={`https://wa.me/${wa(o.customerPhone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">Send the order link on WhatsApp</a>
                <a className="s-btn s-btn--sm s-btn--line" href={link} target="_blank" rel="noopener noreferrer"><Icon id="link" size={14} /> Customer&apos;s order page</a>
              </div>
            )}
          </section>

          <section className="o-card" aria-labelledby="hist-h">
            <h2 id="hist-h">History</h2>
            <Events events={d.events} />
          </section>
        </div>

        <div style={{ display: "grid", gap: "1.2rem" }}>
          <section className="o-card" aria-labelledby="act-h">
            <h2 id="act-h">Actions</h2>
            <OrderActions orderId={o.id} status={status} groups={d.groups.map((g) => g.status as GroupStatus)} />
            {!["pending_confirmation", "out_of_stock", "stock_reserved", "processing", "packed", "ready_for_dispatch", "on_hold"].includes(status) && <p className="o-sub">No actions left for this order. Delivery updates appear under Parcels as the courier reports them.</p>}
          </section>

          <section className="o-card" aria-labelledby="money-h">
            <h2 id="money-h">Money</h2>
            <div className="o-money">
              <div><span>Customer pays (cash on delivery)</span><span className="mono">{formatLkr(o.totalCents)}</span></div>
              <div className="neg"><span>Company price (supplier + Smarttime)</span><span className="mono">−{formatLkr(d.money.smartCents)}</span></div>
              <div><span>Your gross margin</span><span className="mono">{formatLkr(d.money.grossCents)}</span></div>
              <div className="neg"><span>Delivery cost (estimate)</span><span className="mono">−{formatLkr(d.money.deliveryCostCents)}</span></div>
              {d.money.deliveryChargeCents > 0 && <div><span>Delivery charge paid by the customer</span><span className="mono">+{formatLkr(d.money.deliveryChargeCents)}</span></div>}
              <div className="total"><span>Estimated earnings</span><span className="mono">{formatLkr(d.money.estimatedCents)}</span></div>
            </div>
            <p className="o-sub">Worked out when the order was placed. Paid out after delivery once finance is connected.</p>
          </section>

          <section className="o-card" aria-labelledby="parcels-h">
            <h2 id="parcels-h">Parcels</h2>
            {d.groups.map((g) => (
              <div key={g.number} style={{ display: "grid", gap: ".6rem", fontSize: ".9rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: ".6rem", flexWrap: "wrap" }}>
                  <span>Parcel {g.number}{g.dueBy && !g.dispatchedAt && g.status !== "cancelled" && <span className="o-sub">Supplier aims to dispatch by {g.dueBy.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short" })}</span>}</span>
                  <GroupPill status={g.status} />
                </div>
                {g.shipment && g.shipment.status !== "booked" && <><ShipmentSummary s={g.shipment} /><TrackingHistory s={g.shipment} showSource={false} /></>}
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
