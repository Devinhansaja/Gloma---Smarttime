/**
 * Phase 5: couriers, shipments and tracking events.
 * No courier API is connected: shipments are booked by hand (with the courier's own waybill number, or Smarttime's)
 * and tracking arrives by hand or by CSV import. The sandbox courier is test-only and refused in production.
 * Courier credentials are never stored here.
 */
import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, check, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./identity";
import { fulfilmentGroups, orders } from "./orders";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const cents = (name: string) => bigint(name, { mode: "number" });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

/** manual: booked and updated by people (and CSV). sandbox: generated numbers and simulated events, development only. */
export const courierKind = pgEnum("courier_kind", ["manual", "sandbox"]);
export const shipmentStatus = pgEnum("shipment_status", [
  "booked", "dispatched", "in_transit", "out_for_delivery", "delivered", "failed_attempt", "returning", "cancelled",
]);
export const courierEventSource = pgEnum("courier_event_source", ["manual", "csv", "sandbox", "system"]);

export const courierProviders = pgTable("courier_providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  kind: courierKind("kind").notNull().default("manual"),
  active: boolean("active").notNull().default(true),
  /** Public tracking page with {tracking} where the number goes, e.g. https://courier.example/track?n={tracking}. */
  trackingUrl: text("tracking_url"),
  phone: text("phone"),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("courier_providers_code_uq").on(t.code),
  check("courier_providers_code", sql`${t.code} ~ '^[a-z0-9][a-z0-9-]{1,39}$'`),
  check("courier_providers_url", sql`${t.trackingUrl} IS NULL OR (${t.trackingUrl} ~ '^https://[^[:space:]]+$' AND position('{tracking}' in ${t.trackingUrl}) > 0)`),
]);

/** One courier booking for one parcel. Rebooking cancels the old one, so a parcel has at most one live shipment. */
export const shipments = pgTable("shipments", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
  groupId: uuid("group_id").notNull().references(() => fulfilmentGroups.id, { onDelete: "restrict" }),
  providerId: uuid("provider_id").notNull().references(() => courierProviders.id, { onDelete: "restrict" }),
  trackingNumber: text("tracking_number").notNull(),
  status: shipmentStatus("status").notNull().default("booked"),
  codAmountCents: cents("cod_amount_cents").notNull(),
  attempts: integer("attempts").notNull().default(0), // failed delivery attempts
  receivedBy: text("received_by"),
  bookedBy: uuid("booked_by").references(() => users.id, { onDelete: "restrict" }),
  bookedAt: created(),
  dispatchedAt: ts("dispatched_at"),
  deliveredAt: ts("delivered_at"),
  lastEventAt: ts("last_event_at"),
  cancelledAt: ts("cancelled_at"),
  cancelReason: text("cancel_reason"),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("shipments_live_group_uq").on(t.groupId).where(sql`${t.status} <> 'cancelled'`),
  uniqueIndex("shipments_tracking_uq").on(t.providerId, t.trackingNumber).where(sql`${t.status} <> 'cancelled'`),
  index("shipments_status_idx").on(t.status, t.providerId),
  check("shipments_tracking", sql`${t.trackingNumber} ~ '^[A-Z0-9][A-Z0-9-]{3,39}$'`),
  check("shipments_cod", sql`${t.codAmountCents} >= 0`),
  check("shipments_attempts", sql`${t.attempts} >= 0`),
  check("shipments_cancelled", sql`(${t.status} = 'cancelled') = (${t.cancelledAt} IS NOT NULL)`),
]);

/** Append-only tracking history (UPDATE / DELETE blocked by a trigger, migration 0008). */
export const courierEvents = pgTable("courier_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "restrict" }),
  status: shipmentStatus("status").notNull(),
  occurredAt: ts("occurred_at").notNull(),
  location: text("location"),
  note: text("note"),
  source: courierEventSource("source").notNull(),
  /** Same update imported twice is recorded once. */
  dedupeKey: text("dedupe_key").notNull(),
  /** false when the update arrived late or out of order and did not change the shipment's status. */
  applied: boolean("applied").notNull(),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: created(),
}, (t) => [
  uniqueIndex("courier_events_dedupe_uq").on(t.shipmentId, t.dedupeKey),
  index("courier_events_shipment_idx").on(t.shipmentId, t.occurredAt),
]);
