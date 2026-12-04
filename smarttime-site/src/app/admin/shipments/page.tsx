import Link from "next/link";
import { requirePermission } from "@/server/auth/session";
import { actorOf } from "@/server/auth/guard";
import { getDb } from "@/server/db/client";
import { staffCan } from "@/server/auth/rbac";
import { activeProviders, adminShipments, TRACKING_CSV_COLUMNS, type ShipmentTab } from "@/server/logistics/service";
import { importTrackingAction } from "@/server/logistics/actions";
import { SHIPMENT_LABEL, type ShipmentStatus } from "@/server/logistics/shipping";
import { formatLkr } from "@/server/lib/money";
import { ActionForm, FieldError, ResultList } from "@/components/admin/ActionForm";
import { Empty, fmtDateTime, PageHead, Tabs } from "@/components/admin/ui";

export const metadata = { title: "Shipments" };
const TABS: { key: ShipmentTab; label: string }[] = [
  { key: "booked", label: "Waiting for pickup" }, { key: "on_the_way", label: "On the way" }, { key: "problems", label: "Problems" }, { key: "delivered", label: "Delivered" }, { key: "all", label: "All" },
];
const TONE: Partial<Record<ShipmentStatus, string>> = { delivered: "ok", failed_attempt: "bad", returning: "warn", booked: "muted" };

export default async function Shipments({ searchParams }: { searchParams: Promise<{ tab?: string; courier?: string; q?: string }> }) {
  const sp = await searchParams;
  const auth = await requirePermission("orders.read_all", "/admin/shipments");
  const actor = actorOf(auth);
  const db = await getDb();
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "on_the_way";
  const [{ list, counts }, couriers] = await Promise.all([adminShipments(db, actor, { tab, providerId: sp.courier, q: sp.q }), activeProviders(db)]);
  const support = staffCan(actor.grants, "orders.support");
  const href = (t: ShipmentTab) => `/admin/shipments?tab=${t}${sp.courier ? `&courier=${sp.courier}` : ""}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;
  return (
    <>
      <PageHead kicker="Admin" title="Shipments"
        lead="Parcels booked with couriers and where they are. No courier system is connected: updates are typed in on the order, or imported from a courier's CSV report below." />
      <Tabs current={tab} items={TABS.map((t) => ({ key: t.key, label: `${t.label} (${counts[t.key]})`, href: href(t.key) }))} />
      <form className="o-filters" role="search" action="/admin/shipments">
        <input type="hidden" name="tab" value={tab} />
        <label className="sr-only" htmlFor="sq">Search</label>
        <input id="sq" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Waybill or order number" />
        <label className="sr-only" htmlFor="sc">Courier</label>
        <select id="sc" name="courier" defaultValue={sp.courier ?? ""}><option value="">All couriers</option>{couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="p-btn p-btn--line p-btn--sm" type="submit">Search</button>
      </form>
      {list.length === 0 ? <Empty>No shipments here.</Empty> : (
        <div className="p-scroll"><table className="p-table">
          <thead><tr><th>Waybill</th><th>Order</th><th>Courier</th><th>Supplier</th><th>To</th><th className="num">Cash to collect</th><th>Status</th><th>Last update</th></tr></thead>
          <tbody>{list.map(({ s, ref, orderId, courier, supplier, district, parcel }) => (
            <tr key={s.id}>
              <td className="mono">{s.trackingNumber}</td>
              <td><Link className="o-ref" href={`/admin/orders/${orderId}`}>{ref}</Link><span className="o-sub">parcel {parcel}</span></td>
              <td>{courier}</td><td>{supplier}</td><td>{district}</td>
              <td className="num mono">{formatLkr(s.codAmountCents)}</td>
              <td><span className={`p-pill p-pill--${TONE[s.status as ShipmentStatus] ?? "info"}`} style={{ textTransform: "none" }}>{SHIPMENT_LABEL[s.status as ShipmentStatus]}</span>{s.attempts > 0 && <span className="o-sub">{s.attempts} failed attempt{s.attempts === 1 ? "" : "s"}</span>}</td>
              <td>{fmtDateTime(s.lastEventAt ?? s.bookedAt)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}

      {support && (
        <div className="p-grid" style={{ marginTop: "1.4rem" }}>
          <section className="p-card" aria-labelledby="imp-h">
            <h2 id="imp-h">Import a courier&apos;s tracking report</h2>
            <p className="lp-foot" style={{ marginTop: 0 }}>
              CSV with a header row. Needed: <span className="mono">tracking_number, status, occurred_at</span>; optional: <span className="mono">{TRACKING_CSV_COLUMNS.slice(3).join(", ")}</span>.
              Status: in_transit, out_for_delivery, delivered, failed (or failed_attempt), returning (or RTS). Time: <span className="mono">2026-12-04 14:30</span> in Sri Lankan time, or ISO with an offset.
              Every row is checked first; if any is wrong, nothing is imported. The same report imported twice changes nothing.
            </p>
            <ActionForm action={importTrackingAction}>
              <div className="s-field">
                <label htmlFor="imp-c">Courier</label>
                <select id="imp-c" name="providerId" defaultValue={couriers[0]?.id}>{couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <FieldError name="providerId" />
              </div>
              <div className="s-field"><label htmlFor="imp-f">CSV file (up to 1 MB, 2,000 rows)</label><input id="imp-f" name="file" type="file" accept=".csv,text/csv" /><FieldError name="file" /></div>
              <div><button className="p-btn" type="submit">Check and import</button></div>
              <ResultList />
            </ActionForm>
          </section>
          <aside className="p-card" aria-labelledby="man-h">
            <h2 id="man-h">Pickup lists</h2>
            <p className="lp-foot" style={{ marginTop: 0 }}>Parcels booked with a courier and not yet handed over, from every supplier, as CSV for the courier. Contains customer names, phones and addresses: share it only with that courier. Each download is logged.</p>
            <ul style={{ display: "grid", gap: ".4rem", marginTop: ".6rem" }}>
              {couriers.map((c) => <li key={c.id}><a href={`/admin/shipments/manifest?provider=${c.id}`}>{c.name}</a></li>)}
            </ul>
          </aside>
        </div>
      )}
    </>
  );
}
