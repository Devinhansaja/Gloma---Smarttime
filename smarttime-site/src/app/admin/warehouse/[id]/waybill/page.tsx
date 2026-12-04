import { notFound } from "next/navigation";
import { staffContext } from "@/server/auth/current";
import { AccessDenied } from "@/server/auth/rbac";
import { waybill } from "@/server/logistics/service";
import PrintButton from "@/components/orders/PrintButton";

export const metadata = { title: "Waybill", robots: { index: false } };

/**
 * Printable waybill label for the outside of the parcel: waybill number, courier, sender, recipient and cash to collect.
 * No product prices. When the courier gives its own printed waybill, that one goes on the parcel and this is a copy.
 */
export default async function Waybill({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, db } = await staffContext("/admin/warehouse");
  const w = await waybill(db, actor, id).catch((e) => { if (e instanceof AccessDenied) notFound(); throw e; });
  if (!w.shipment || !w.courier) notFound();
  const { o, g, shipment: s, courier: c } = w;
  return (
    <>
      <div className="slip-noprint" style={{ marginBottom: "1rem", display: "flex", gap: ".6rem", alignItems: "center", flexWrap: "wrap" }}>
        <PrintButton />
        <span className="o-sub">Print on A6 or A4 and stick it on the parcel.{c.kind === "sandbox" ? " This is a TEST courier: don't send a real parcel with it." : ""}</span>
      </div>
      <article className="slip waybill" aria-label="Waybill">
        <div className="waybill__top">
          <div>
            <p className="waybill__courier">{c.name}{c.kind === "sandbox" && <span className="o-test"> TEST, NOT A REAL COURIER</span>}</p>
            <p className="waybill__no mono">{s.trackingNumber}</p>
            <p>Order <b className="mono">{o.reference}</b> · parcel {g.number} of {w.parcels}</p>
          </div>
          <div className="waybill__cod">
            <p>Cash on delivery</p>
            <p className="big mono">{w.cod}</p>
          </div>
        </div>
        <div className="slip-grid">
          <div>
            <b>To</b>
            <p className="waybill__to">{o.customerName}<br />{o.address}<br />{o.city}{o.postalCode ? ` ${o.postalCode}` : ""}<br />{o.district} District</p>
            <p className="mono">{o.customerPhone}{o.customerPhone2 && ` / ${o.customerPhone2}`}</p>
            {o.deliveryInstructions && <p><i>{o.deliveryInstructions}</i></p>}
          </div>
          <div>
            <b>From</b>
            <p>{w.supplier.name}{w.from?.district ? <><br />{w.from.district}</> : null}{w.supplier.phone ? <><br />{w.supplier.phone}</> : null}</p>
            <p className="o-sub">If undelivered, return to the sender.</p>
          </div>
        </div>
        <p style={{ marginTop: "1rem", fontSize: ".85rem" }}>Booked {s.bookedAt.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "long", year: "numeric" })} · Received by: ____________________ &nbsp; Signature: ____________</p>
      </article>
    </>
  );
}
