/**
 * Shipment rules. Pure functions only (no database), shared by the services, the CSV import and the pages.
 *
 * booked (waybill made) → dispatched (handed to the courier: the parcel leaves and its stock is taken off) → then the
 * courier's updates: in_transit, out_for_delivery, delivered, failed_attempt (the courier may try again) or returning
 * (going back to the supplier). Couriers skip steps, so any forward update is accepted; delivered and returning are final
 * here (what happens to a returned parcel is Phase 7). A booking can be cancelled only before it is handed over.
 */
import type { GroupStatus } from "../orders/machine";

export type ShipmentStatus = "booked" | "dispatched" | "in_transit" | "out_for_delivery" | "delivered" | "failed_attempt" | "returning" | "cancelled";
/** Updates a person or a courier report can record. */
export type TrackingStatus = "in_transit" | "out_for_delivery" | "delivered" | "failed_attempt" | "returning";
export const TRACKING_STATUSES: readonly TrackingStatus[] = ["in_transit", "out_for_delivery", "delivered", "failed_attempt", "returning"];

const NEXT: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  booked: [],
  dispatched: ["in_transit", "out_for_delivery", "delivered", "failed_attempt", "returning"],
  in_transit: ["out_for_delivery", "delivered", "failed_attempt", "returning"],
  out_for_delivery: ["in_transit", "delivered", "failed_attempt", "returning"],
  failed_attempt: ["in_transit", "out_for_delivery", "delivered", "returning"],
  delivered: [],
  returning: [],
  cancelled: [],
};

/** May this update move the shipment on? The same status again (a new scan, a new place) is allowed but changes nothing. */
export function trackingMove(from: ShipmentStatus, to: TrackingStatus): "move" | "same" | "refused" {
  if (from === to && !["delivered", "returning"].includes(from)) return "same";
  return NEXT[from].includes(to) ? "move" : "refused";
}

export const isFinal = (s: ShipmentStatus) => s === "delivered" || s === "returning" || s === "cancelled";

/** The parcel's status that goes with its shipment's. */
export const GROUP_FOR: Record<Exclude<ShipmentStatus, "booked" | "cancelled">, GroupStatus> = {
  dispatched: "dispatched", in_transit: "in_transit", out_for_delivery: "out_for_delivery", delivered: "delivered",
  failed_attempt: "delivery_failed", returning: "returning",
};

export const SHIPMENT_LABEL: Record<ShipmentStatus, string> = {
  booked: "Booked, not handed over", dispatched: "Handed to the courier", in_transit: "In transit", out_for_delivery: "Out for delivery",
  delivered: "Delivered", failed_attempt: "Delivery attempt failed", returning: "Returning to the supplier", cancelled: "Booking cancelled",
};

/** Words couriers' reports use, mapped to ours. Anything else is an error, never a guess. */
const SYNONYMS: Record<string, TrackingStatus> = {
  in_transit: "in_transit", "in transit": "in_transit", transit: "in_transit",
  out_for_delivery: "out_for_delivery", "out for delivery": "out_for_delivery",
  delivered: "delivered",
  failed_attempt: "failed_attempt", failed: "failed_attempt", "failed delivery": "failed_attempt", "delivery failed": "failed_attempt", undelivered: "failed_attempt",
  returning: "returning", "return to sender": "returning", rts: "returning", "returned to sender": "returning",
};
export const parseTrackingStatus = (v: string): TrackingStatus | null => {
  const k = v.trim().toLowerCase();
  return SYNONYMS[k] ?? SYNONYMS[k.replace(/[-_\s]+/g, " ")] ?? null;
};

/**
 * A time in a courier report: ISO 8601 with an offset, or "YYYY-MM-DD HH:MM[:SS]" / "YYYY-MM-DDTHH:MM", read as Sri Lankan
 * time (UTC+05:30). Anything else is rejected rather than guessed (no DD/MM vs MM/DD ambiguity).
 */
export function parseEventTime(v: string): Date | null {
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(t)) { const d = new Date(t); return isNaN(+d) ? null : d; }
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map((x) => Number(x ?? 0));
  if (h > 23 || mi > 59 || se > 59) return null;
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null; // 2026-02-30 and the like
  return new Date(Date.UTC(y, mo - 1, d, h, mi, se) - 330 * 60_000);
}

/** Waybill / tracking numbers: letters, digits and dashes, upper case, spaces removed. */
export const normalizeTracking = (v: string) => v.trim().toUpperCase().replace(/\s+/g, "");
export const validTracking = (v: string) => /^[A-Z0-9][A-Z0-9-]{3,39}$/.test(v);

/** A courier's public tracking page for a number, when the courier has one configured. */
export const trackingLink = (template: string | null | undefined, tracking: string) =>
  template ? template.replace("{tracking}", encodeURIComponent(tracking)) : null;
