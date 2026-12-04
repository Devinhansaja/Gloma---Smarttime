/** The order history as a timeline. Staff and sellers see who did what; suppliers see their parcel's steps. */
import { GROUP_LABEL, ORDER_LABEL, PAYMENT_LABEL, type GroupStatus, type OrderStatus, type PaymentStatus } from "@/server/orders/machine";

const TEXT: Record<string, string> = {
  placed: "Order placed", confirmed: "Confirmed", stock_reserved: "Stock reserved", out_of_stock: "Not enough stock to confirm",
  cancelled: "Cancelled", held: "Put on hold", resumed: "Resumed", status_changed: "Status changed",
};
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export type EventRow = { e: { id: number; type: string; toStatus: string | null; note: string | null; metadata: Record<string, unknown> | null; createdAt: Date }; actor: string | null };

function label({ type, toStatus, metadata }: EventRow["e"]) {
  if (type.startsWith("parcel_")) return `Parcel ${metadata?.parcel ?? ""}: ${GROUP_LABEL[toStatus as GroupStatus] ?? toStatus}`;
  if (type === "status_changed") return `Order: ${ORDER_LABEL[toStatus as OrderStatus] ?? toStatus}`;
  if (type === "payment_status_changed") return `Payment: ${PAYMENT_LABEL[toStatus as PaymentStatus] ?? toStatus}`;
  if (type === "shipment_booked") return `Parcel ${metadata?.parcel ?? ""}: booked with ${metadata?.courier ?? "a courier"}${metadata?.tracking ? `, waybill ${metadata.tracking}` : ""}`;
  if (type === "shipment_cancelled") return `Courier booking cancelled${metadata?.tracking ? ` (waybill ${metadata.tracking})` : ""}`;
  return TEXT[type] ?? type;
}

export default function Events({ events, showActor = true }: { events: EventRow[]; showActor?: boolean }) {
  return (
    <ol className="o-events" aria-label="History">
      {events.map(({ e, actor }) => (
        <li key={e.id}>
          <b>{label(e)}</b>
          {e.note && <> · {e.note}</>}
          <small>{when(e.createdAt)}{showActor ? ` · ${actor ?? (e.type === "placed" ? "Customer" : "System")}` : ""}</small>
        </li>
      ))}
    </ol>
  );
}
