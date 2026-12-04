import Link from "next/link";
import { notFound } from "next/navigation";
import { staffContext } from "@/server/auth/current";
import { AccessDenied } from "@/server/auth/rbac";
import { supplierGroup } from "@/server/orders/service";
import { GROUP_ACTION_LABEL, nextGroupAction, type GroupStatus } from "@/server/orders/machine";
import { groupAction, orderAction } from "@/server/orders/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { PageHead } from "@/components/admin/ui";
import { GroupPill } from "@/components/orders/Pills";
import Events from "@/components/orders/Events";
import { formatLkr } from "@/server/lib/money";
import { activeProviders } from "@/server/logistics/service";
import ShipmentPanel from "@/components/orders/Shipment";

export const metadata = { title: "Parcel" };

export default async function SmarttimeParcel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, db } = await staffContext("/admin/warehouse");
  const p = await supplierGroup(db, actor, id).catch((e) => { if (e instanceof AccessDenied) notFound(); throw e; });
  const { group: g, order: o } = p;
  const next = nextGroupAction(g.status as GroupStatus);
  const held = o.status === "on_hold";
  const couriers = (await activeProviders(db)).map((c) => ({ id: c.id, name: c.name, kind: c.kind }));
  const needsBooking = next === "dispatch" && !p.shipment;
  return (
    <>
      <p style={{ marginBottom: ".8rem" }}><Link href="/admin/warehouse">← Smarttime warehouse</Link></p>
      <PageHead kicker={`Parcel ${g.number} of ${p.parcels}`} title={o.reference} lead={<>Sold by {o.seller} · <GroupPill status={g.status} /></>} actions={<Link className="p-btn p-btn--line" href={`/admin/warehouse/${g.id}/slip`} target="_blank">Packing slip</Link>} />
      {held && <div className="o-warn" style={{ marginBottom: "1rem" }}>On hold: {o.holdReason}. Don&apos;t send it until it is resumed.</div>}
      {o.status === "cancelled" && <div className="o-warn" style={{ marginBottom: "1rem" }}>This order was cancelled. If you picked the items, put them back on the shelf: their stock has been released.</div>}
      <div className="o-grid">
        <div style={{ display: "grid", gap: "1.2rem" }}>
          <section className="o-card" aria-labelledby="pk-h">
            <h2 id="pk-h">To pack</h2>
            <div className="p-scroll" style={{ border: 0 }}>
              <table className="p-table">
                <thead><tr><th>Product</th><th>SKU</th><th className="num">Qty</th><th>From</th></tr></thead>
                <tbody>{p.items.map((i) => (
                  <tr key={i.id}><td>{i.name}{i.option && <span className="o-sub">{i.option}</span>}</td><td className="mono">{i.sku}</td><td className="num mono">{i.qty}</td>
                    <td>{i.from.map((f) => `${f.qty} from ${f.warehouse}`).join(", ")}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </section>
          <section className="o-card" aria-labelledby="to-h">
            <h2 id="to-h">Deliver to</h2>
            <dl className="o-dl">
              <dt>Name</dt><dd>{o.customerName}</dd>
              <dt>Phone</dt><dd>{o.customerPhone}{o.customerPhone2 && ` · ${o.customerPhone2}`}</dd>
              <dt>Address</dt><dd>{o.address}, {o.city}{o.postalCode ? ` ${o.postalCode}` : ""}, {o.district}</dd>
              {o.deliveryInstructions && <><dt>Note</dt><dd>{o.deliveryInstructions}</dd></>}
              <dt>Collect</dt><dd><b>{formatLkr(g.codAmountCents)}</b> cash on delivery</dd>
            </dl>
          </section>
          <section className="o-card" aria-labelledby="h-h"><h2 id="h-h">History</h2><Events events={p.events} /></section>
        </div>
        <section className="o-card" aria-labelledby="a-h" style={{ alignSelf: "start" }}>
          <h2 id="a-h">Next step</h2>
          {needsBooking && !held ? <p className="o-sub">Book a courier below, put the waybill on the parcel, then hand it over.</p> : next && !held && o.status !== "cancelled" ? (
            <ActionForm action={groupAction} className="">
              <input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="step" value={next} />
              <button className="p-btn" type="submit">{GROUP_ACTION_LABEL[next]}</button>
            </ActionForm>
          ) : <p className="o-sub">{p.shipment && p.shipment.status !== "booked" ? "With the courier. Record what the courier reports below." : "Nothing to do now."}</p>}
          {!held && ["stock_reserved", "processing", "packed", "ready_for_dispatch"].includes(g.status) && o.status !== "cancelled" && (
            <details className="o-acts">
              <summary>Report a problem</summary>
              <ActionForm action={orderAction} className="">
                <input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="op" value="hold" />
                <label className="sr-only" htmlFor="prob">What is wrong?</label>
                <input id="prob" type="text" name="reason" maxLength={300} placeholder="e.g. item damaged, short of stock" />
                <FieldError name="reason" />
                <button className="p-btn p-btn--line p-btn--sm" type="submit">Put the order on hold</button>
              </ActionForm>
              <p className="o-sub">The reseller is told and decides whether to resume or cancel.</p>
            </details>
          )}
          <h2 id="c-h" style={{ marginTop: "1.4rem" }}>Courier</h2>
          <ShipmentPanel groupId={g.id} groupStatus={g.status} shipment={p.shipment} couriers={couriers} waybillHref={`/admin/warehouse/${g.id}/waybill`}
            blocked={held ? "On hold: nothing can be booked until it is resumed." : o.status === "cancelled" ? "Cancelled." : null} />
        </section>
      </div>
    </>
  );
}
