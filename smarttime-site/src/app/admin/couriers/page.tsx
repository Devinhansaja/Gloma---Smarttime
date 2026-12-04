import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { listProviders } from "@/server/logistics/service";
import { courierActiveAction, createCourierAction } from "@/server/logistics/actions";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { Empty, PageHead } from "@/components/admin/ui";

export const metadata = { title: "Couriers" };

export default async function Couriers() {
  const auth = await requirePermission("couriers.manage", "/admin/couriers");
  const rows = await listProviders(await getDb(), actorOf(auth));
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
    </>
  );
}
