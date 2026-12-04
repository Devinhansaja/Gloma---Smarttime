import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icons";
import { getDb } from "@/server/db/client";
import { customerOrders } from "@/server/orders/service";
import { customerStep, ORDER_LABEL } from "@/server/orders/machine";
import { formatLkr } from "@/server/lib/money";
import { SHIPMENT_LABEL } from "@/server/logistics/shipping";

// The address holds the customer's private key: never indexed, never sent to other sites as a referrer.
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

const STEPS = ["Order received", "Being prepared", "On the way", "Delivered"];
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const wa = (n: string) => (n.startsWith("+") ? n.slice(1) : `94${n.slice(1)}`);

export default async function CustomerOrder({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const list = await customerOrders(await getDb(), key);
  if (!list.length) notFound();
  const total = list.reduce((s, o) => s + o.totalCents, 0);

  return (
    <div className="s-wrap">
      <div className="s-order">
        <div className="s-done__icon"><Icon id="check" size={34} /></div>
        <p className="s-label">Thank you, {list[0].customerName.split(" ")[0]}</p>
        <h1>{list.length === 1 ? `Order ${list[0].reference}` : `${list.length} orders placed`}</h1>
        <p className="s-order__lead">
          {list.every((o) => o.status === "delivered")
            ? <>Delivered. You paid <b>{formatLkr(total)}</b> in cash on delivery.</>
            : <>Pay <b>{formatLkr(total)}</b> in cash when it arrives. Keep this page: bookmark it to check on your order.</>}
          {list.some((o) => o.status === "pending_confirmation") && " The reseller may call you on the number ending " + list[0].phoneEnd + " to confirm."}
        </p>

        {list.map((o) => {
          const step = customerStep(o.status);
          const closed = o.status === "cancelled" || o.status === "returning";
          return (
            <section key={o.reference} className="s-order__card" aria-labelledby={`o-${o.reference}`}>
              <div className="s-order__head">
                <div>
                  <h2 id={`o-${o.reference}`} className="mono">{o.reference}</h2>
                  <p>{o.seller ? <>Sold by <Link href={`/s/${o.seller.handle}`}>{o.seller.name}</Link></> : "Sold by Smarttime"} · {when(o.placedAt)}</p>
                </div>
                <span className="s-status" data-tone={closed ? "bad" : step === 3 ? "good" : "info"}>{ORDER_LABEL[o.status]}</span>
              </div>
              {!closed && (
                <ol className="s-track" aria-label="Progress">
                  {STEPS.map((s, i) => <li key={s} data-done={i <= step} aria-current={i === step ? "step" : undefined}>{s}</li>)}
                </ol>
              )}
              <ul className="s-order__items">
                {o.items.map((i, n) => (
                  <li key={n}><span>{i.qty} × {i.name}{i.option && ` · ${i.option}`}</span><span className="mono">{formatLkr(i.unitPriceCents * i.qty)}</span></li>
                ))}
                <li><span>Delivery</span><span className="mono">{o.deliveryChargeCents ? formatLkr(o.deliveryChargeCents) : "No charge"}</span></li>
                <li className="total"><span>Cash on delivery</span><span className="mono">{formatLkr(o.totalCents)}</span></li>
              </ul>
              {o.shipments.filter((s) => s.trackingNumber).map((s, i) => (
                <div key={i} className="s-trk">
                  <p><b>{o.shipments.length > 1 ? `Parcel ${i + 1}: ` : ""}{s.courier}</b> · waybill <span className="mono">{s.link ? <a href={s.link} target="_blank" rel="noopener noreferrer">{s.trackingNumber}</a> : s.trackingNumber}</span></p>
                  {s.last && <p>{SHIPMENT_LABEL[s.last.status]}{s.last.location ? `, ${s.last.location}` : ""} · {when(s.last.at)}</p>}
                  {s.status === "failed_attempt" && <p>The courier couldn&apos;t deliver it. They will usually try again; keep your phone on, or contact the seller.</p>}
                </div>
              ))}
              {o.status === "delivered" && <p className="s-fine" style={{ textAlign: "left" }}>Something wrong with your order? Contact the seller. Returns are arranged through them.</p>}
              <p className="s-order__to"><b>Delivering to</b> {o.customerName}, {o.city}, {o.district}</p>
              {o.seller && (o.seller.whatsapp || o.seller.phone || o.seller.email) && (
                <p className="s-order__help">Questions? Contact {o.seller.name}:{" "}
                  {o.seller.whatsapp && <a href={`https://wa.me/${wa(o.seller.whatsapp)}?text=${encodeURIComponent(`Order ${o.reference}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  {o.seller.phone && <> · <a href={`tel:${o.seller.phone}`}>{o.seller.phone}</a></>}
                  {o.seller.email && <> · <a href={`mailto:${o.seller.email}?subject=${encodeURIComponent(`Order ${o.reference}`)}`}>Email</a></>}
                </p>
              )}
            </section>
          );
        })}
        <p className="s-fine">The courier&apos;s waybill number appears here once your parcel is handed over.</p>
        <Link className="s-btn s-btn--line" href="/shop" style={{ marginTop: "1.2rem" }}>Keep shopping</Link>
      </div>
    </div>
  );
}
