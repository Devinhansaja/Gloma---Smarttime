/**
 * One parcel's courier panel, for the supplier's parcel page and the admin order page (server component).
 * Before handover: book a courier (waybill number), print the waybill, cancel the booking.
 * After: the tracking history and, until the shipment is closed, a form to record what the courier reported.
 */
import Link from "next/link";
import { ActionForm, FieldError } from "@/components/admin/ActionForm";
import { bookShipmentAction, cancelBookingAction, sandboxAction, trackingAction } from "@/server/logistics/actions";
import { isFinal, SHIPMENT_LABEL, trackingLink, type ShipmentStatus } from "@/server/logistics/shipping";
import type { ShipmentView } from "@/server/logistics/views";

type Courier = { id: string; name: string; kind: string };
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
/** Now in Sri Lanka, as a datetime-local value. */
const nowLocal = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 16);
const SOURCE: Record<string, string> = { manual: "typed in", csv: "courier report", sandbox: "test courier", system: "Smarttime" };

export function TrackingHistory({ s, showSource = true }: { s: ShipmentView; showSource?: boolean }) {
  return (
    <ol className="o-events" aria-label={`Tracking for ${s.trackingNumber}`}>
      {s.events.map((e, i) => (
        <li key={i} data-skipped={!e.applied || undefined}>
          <b>{SHIPMENT_LABEL[e.status]}</b>{e.location && <> · {e.location}</>}{e.note && <> · {e.note}</>}
          <small>{when(e.occurredAt)}{showSource ? ` · ${SOURCE[e.source] ?? e.source}` : ""}{!e.applied ? " · arrived late or out of order, not applied" : ""}</small>
        </li>
      ))}
    </ol>
  );
}

export function ShipmentSummary({ s }: { s: ShipmentView }) {
  const link = trackingLink(s.trackingUrl, s.trackingNumber);
  return (
    <dl className="o-dl">
      <dt>Courier</dt><dd>{s.courier}{s.courierKind === "sandbox" && <span className="o-test"> test only</span>}{s.courierPhone && <> · <a href={`tel:${s.courierPhone.replace(/[^\d+]/g, "")}`}>{s.courierPhone}</a></>}</dd>
      <dt>Waybill</dt><dd className="mono">{link && s.status !== "booked" ? <a href={link} target="_blank" rel="noopener noreferrer">{s.trackingNumber}</a> : s.trackingNumber}</dd>
      <dt>Status</dt><dd>{SHIPMENT_LABEL[s.status]}{s.attempts > 0 && ` · ${s.attempts} failed attempt${s.attempts === 1 ? "" : "s"}`}</dd>
      {s.receivedBy && <><dt>Received by</dt><dd>{s.receivedBy}</dd></>}
    </dl>
  );
}

export default function ShipmentPanel({ groupId, groupStatus, shipment: s, couriers, blocked, waybillHref, sandbox = false }: {
  groupId: string; groupStatus: string; shipment: ShipmentView | null; couriers: Courier[];
  /** Why nothing can be done now (on hold, cancelled), if so. */
  blocked?: string | null; waybillHref?: string; sandbox?: boolean;
}) {
  if (!s) {
    if (!["packed", "ready_for_dispatch"].includes(groupStatus)) return <p className="o-sub">Book a courier once the parcel is packed.</p>;
    if (blocked) return <p className="o-sub">{blocked}</p>;
    if (!couriers.length) return <p className="o-sub">No courier is set up yet. Smarttime adds couriers in Admin: Couriers.</p>;
    return (
      <ActionForm action={bookShipmentAction} className="">
        <input type="hidden" name="groupId" value={groupId} />
        <div className="s-field">
          <label htmlFor={`bk-c-${groupId}`}>Courier</label>
          <select id={`bk-c-${groupId}`} name="providerId" defaultValue={couriers[0].id}>
            {couriers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.kind === "sandbox" ? " (makes up a test number)" : ""}</option>)}
          </select>
          <FieldError name="providerId" />
        </div>
        <div className="s-field">
          <label htmlFor={`bk-t-${groupId}`}>Courier&apos;s waybill number <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label>
          <input id={`bk-t-${groupId}`} name="trackingNumber" maxLength={40} autoComplete="off" placeholder="From the courier's slip or portal" />
          <FieldError name="trackingNumber" />
          <span className="o-sub">Leave it empty for your own rider: the parcel then uses Smarttime&apos;s number.</span>
        </div>
        <button className="p-btn" type="submit">Book courier</button>
      </ActionForm>
    );
  }
  const closed = isFinal(s.status as ShipmentStatus);
  return (
    <div style={{ display: "grid", gap: ".8rem" }}>
      <ShipmentSummary s={s} />
      {waybillHref && <div className="o-acts"><Link className="p-btn p-btn--line p-btn--sm" href={waybillHref} target="_blank">Print waybill</Link></div>}
      {s.status === "booked" && (
        <details>
          <summary>Wrong courier or number? Cancel the booking</summary>
          <ActionForm action={cancelBookingAction} className="" confirmText="Cancel this booking? Remove the waybill from the parcel.">
            <input type="hidden" name="shipmentId" value={s.id} />
            <label className="sr-only" htmlFor={`cb-${s.id}`}>Why</label>
            <input id={`cb-${s.id}`} name="reason" maxLength={300} placeholder="e.g. courier can't collect today" />
            <FieldError name="reason" />
            <button className="p-btn p-btn--line p-btn--sm" type="submit">Cancel booking</button>
          </ActionForm>
        </details>
      )}
      {s.status !== "booked" && <TrackingHistory s={s} />}
      {s.status !== "booked" && !closed && (
        <details>
          <summary>Record a courier update</summary>
          <ActionForm action={trackingAction} className="" reset>
            <input type="hidden" name="shipmentId" value={s.id} />
            <div className="s-field">
              <label htmlFor={`tu-s-${s.id}`}>What happened</label>
              <select id={`tu-s-${s.id}`} name="status" defaultValue="in_transit">
                <option value="in_transit">In transit</option>
                <option value="out_for_delivery">Out for delivery</option>
                <option value="delivered">Delivered</option>
                <option value="failed_attempt">Delivery attempt failed</option>
                <option value="returning">Returning to the supplier</option>
              </select>
              <FieldError name="status" />
            </div>
            <div className="s-field">
              <label htmlFor={`tu-t-${s.id}`}>When (Sri Lankan time)</label>
              <input id={`tu-t-${s.id}`} name="occurredAt" type="datetime-local" defaultValue={nowLocal()} />
              <FieldError name="occurredAt" />
            </div>
            <div className="s-field"><label htmlFor={`tu-l-${s.id}`}>Where <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional)</span></label><input id={`tu-l-${s.id}`} name="location" maxLength={80} /></div>
            <div className="s-field"><label htmlFor={`tu-r-${s.id}`}>Received by <span style={{ fontWeight: 400, color: "var(--muted)" }}>(if delivered)</span></label><input id={`tu-r-${s.id}`} name="receivedBy" maxLength={80} /></div>
            <div className="s-field"><label htmlFor={`tu-n-${s.id}`}>Note <span style={{ fontWeight: 400, color: "var(--muted)" }}>(optional; the reseller sees it)</span></label><input id={`tu-n-${s.id}`} name="note" maxLength={300} placeholder="e.g. customer not at home" /><FieldError name="note" /></div>
            <button className="p-btn p-btn--sm" type="submit">Save update</button>
          </ActionForm>
        </details>
      )}
      {sandbox && s.courierKind === "sandbox" && !closed && s.status !== "booked" && (
        <ActionForm action={sandboxAction} className="">
          <input type="hidden" name="shipmentId" value={s.id} />
          <button className="p-btn p-btn--line p-btn--sm" type="submit">Simulate next update (test courier)</button>
        </ActionForm>
      )}
    </div>
  );
}
