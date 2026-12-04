import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { listProviders } from "@/server/logistics/service";
import { courierActiveAction, createCourierAction } from "@/server/logistics/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { staffCan } from "@/server/auth/rbac";
import { deliverySettings } from "@/server/orders/service";
import { deliverySettingsAction } from "@/server/orders/actions";
import { formatLkr } from "@/server/lib/money";
import { Empty, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Couriers" };

export default async function Couriers() {
  const auth = await requirePermission("couriers.manage", "/admin/couriers");
  const db = await getDb();
  const [rows, delivery] = await Promise.all([listProviders(db, actorOf(auth)), deliverySettings(db)]);
  const canSettings = staffCan(auth.grants, "settings.manage");
  const rupees = (c: number | null) => (c == null ? "" : String(c / 100));
  return (
    <>
      <PageHead kicker="Admin" title="Couriers"
        lead="The courier companies Smarttime and its suppliers book parcels with. No courier's system is connected: bookings and tracking are entered by hand or imported from the courier's CSV reports. A courier with an official API can be connected later, with its documentation and credentials." />
      <div className="p-grid">
        <section className="p-card" aria-labelledby="cl-h">
          <h2 id="cl-h">Couriers</h2>
          {rows.length === 0 ? <Empty>No couriers yet.</Empty> : (
            <div className="p-scroll" style={{ border: 0 }}><table className="p-table">
              <thead><tr><th>Courier</th><th>Tracking page</th><th className="num">Parcels out</th><th>Status</th><th></th></tr></thead>
              <tbody>{rows.map(({ p, live }) => (
                <tr key={p.id}>
                  <td>{p.name}{p.kind === "sandbox" && <span className="o-test">test only</span>}<span className="o-sub mono">{p.code}</span>{p.phone && <span className="o-sub">{p.phone}</span>}</td>
                  <td className="mono" style={{ wordBreak: "break-all", fontSize: ".8rem" }}>{p.trackingUrl ?? "—"}</td>
                  <td className="num mono">{live}</td>
                  <td><span className={`p-pill p-pill--${p.active ? "ok" : "muted"}`}>{p.active ? "In use" : "Off"}</span></td>
                  <td>
                    <ActionForm action={courierActiveAction} className="">
                      <input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={String(!p.active)} />
                      <button className="p-btn p-btn--line p-btn--sm" type="submit">{p.active ? "Switch off" : "Switch on"}</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <p className="lp-foot">Switching a courier off stops new bookings; parcels already with it keep their tracking.</p>
        </section>
        <aside className="p-card" aria-labelledby="cn-h">
          <h2 id="cn-h">Add a courier</h2>
          <ActionForm action={createCourierAction} success="Courier added." reset>
            <div className="s-field"><label htmlFor="cr-name">Name</label><input id="cr-name" name="name" maxLength={60} /><FieldError name="name" /></div>
            <div className="s-field"><label htmlFor="cr-code">Short name <span style={{ fontWeight: 400, color: "var(--muted)" }}>(for reports, e.g. city-courier)</span></label><input id="cr-code" name="code" maxLength={40} /><FieldError name="code" /></div>
            <div className="s-field"><label htmlFor="cr-url">Public tracking page <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label><input id="cr-url" name="trackingUrl" placeholder="https://…?number={tracking}" /><FieldError name="trackingUrl" /><span className="o-sub">Copy it from the courier&apos;s own website; put {"{tracking}"} where the waybill number goes.</span></div>
            <div className="s-field"><label htmlFor="cr-phone">Phone <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label><input id="cr-phone" name="phone" inputMode="tel" /><FieldError name="phone" /></div>
            <div className="s-field"><label htmlFor="cr-note">Note <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label><input id="cr-note" name="note" maxLength={300} /></div>
            <div><button className="p-btn" type="submit">Add courier</button></div>
          </ActionForm>
        </aside>
      </div>
      <section className="p-card" aria-labelledby="del-h" style={{ marginTop: "1.2rem" }}>
        <h2 id="del-h">Delivery</h2>
        <p className="lp-foot" style={{ marginTop: 0 }}>
          Courier cost is what one parcel costs to send; an order from two suppliers is two parcels. It comes off the reseller&apos;s estimated earnings.
          The delivery charge is what the customer pays on top of the products, once per reseller order. Orders stay closed until both are set.
        </p>
        {(delivery.costCents == null || delivery.chargeCents == null) && (
          <div className="s-note" style={{ margin: ".6rem 0", background: "var(--bad-bg)", color: "var(--bad)" }}>
            <span><b>Ordering is closed.</b> Set both delivery figures to open checkout and manual orders.</span>
          </div>
        )}
        <p style={{ fontSize: ".9rem" }}>
          Now: courier cost <b className="mono">{delivery.costCents == null ? "not set" : formatLkr(delivery.costCents)}</b> per parcel ·
          customer charge <b className="mono">{delivery.chargeCents == null ? "not set" : delivery.chargeCents === 0 ? "free" : formatLkr(delivery.chargeCents)}</b> per order
        </p>
        {canSettings ? (
          <ActionForm action={deliverySettingsAction} success="Delivery figures saved. New orders use them; placed orders keep theirs.">
            <div className="p-row">
              <div className="s-field"><label htmlFor="dl-cost">Courier cost per parcel (Rs)</label><input id="dl-cost" name="cost" inputMode="decimal" defaultValue={rupees(delivery.costCents)} required /><FieldError name="cost" /></div>
              <div className="s-field"><label htmlFor="dl-charge">Delivery charge to the customer (Rs)</label><input id="dl-charge" name="charge" inputMode="decimal" defaultValue={rupees(delivery.chargeCents)} placeholder="0 for free delivery" required /><FieldError name="charge" /></div>
            </div>
            <div><button className="p-btn" type="submit">Save delivery figures</button></div>
          </ActionForm>
        ) : <p className="o-sub">Changing these needs the settings permission.</p>}
      </section>
    </>
  );
}
