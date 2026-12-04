import { notFound } from "next/navigation";
import { staffContext } from "@/server/auth/current";
import { AccessDenied } from "@/server/auth/rbac";
import { supplierGroup } from "@/server/orders/service";
import { formatLkr } from "@/server/lib/money";
import PrintButton from "@/components/orders/PrintButton";

export const metadata = { title: "Packing slip", robots: { index: false } };

/** Printable packing slip: goes in or on the parcel. No prices other than the cash to collect. */
export default async function Slip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, db } = await staffContext("/admin/warehouse");
  const p = await supplierGroup(db, actor, id).catch((e) => { if (e instanceof AccessDenied) notFound(); throw e; });
  const { group: g, order: o } = p;
  return (
    <>
      <div className="slip-noprint" style={{ marginBottom: "1rem", display: "flex", gap: ".6rem" }}><PrintButton /></div>
      <article className="slip">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start" }}>
          <div><h1>Packing slip</h1><p>Order <b className="mono">{o.reference}</b> · parcel {g.number} of {p.parcels}</p><p>{o.placedAt.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "long", year: "numeric" })}</p></div>
          <div style={{ textAlign: "right" }}><p>Cash to collect</p><p className="big mono">{formatLkr(g.codAmountCents)}</p></div>
        </div>
        <div className="slip-grid">
          <div><b>Deliver to</b><p>{o.customerName}<br />{o.address}<br />{o.city}{o.postalCode ? ` ${o.postalCode}` : ""}<br />{o.district} District<br />{o.customerPhone}{o.customerPhone2 && ` / ${o.customerPhone2}`}</p>{o.deliveryInstructions && <p><i>{o.deliveryInstructions}</i></p>}</div>
          <div><b>From</b><p>{p.supplier}<br />for {o.seller}</p></div>
        </div>
        <table>
          <thead><tr><th>✓</th><th>Product</th><th>SKU</th><th>Qty</th><th>Shelf</th></tr></thead>
          <tbody>{p.items.map((i) => (
            <tr key={i.id}><td>☐</td><td>{i.name}{i.option && ` · ${i.option}`}</td><td className="mono">{i.sku}</td><td>{i.qty}</td><td>{i.from.map((f) => `${f.warehouse} ×${f.qty}`).join(", ")}</td></tr>
          ))}</tbody>
        </table>
        <p style={{ marginTop: "1.4rem", fontSize: ".85rem" }}>Packed by: ____________________ &nbsp; Date: ____________</p>
      </article>
    </>
  );
}
