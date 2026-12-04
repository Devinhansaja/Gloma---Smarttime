/**
 * Logistics: courier companies, booking a parcel with a courier (the waybill), handing it over, tracking updates (typed
 * in, imported from a courier's CSV report, or simulated by the sandbox courier), and courier manifests.
 *
 * Every tracking update is stored once in the append-only courier_events table. An update moves the shipment, its parcel
 * and the order on only when it is allowed and not older than the last one, so a late or repeated report never sends a
 * delivered parcel back "in transit". All of it runs in one transaction with the order locked, like the order service.
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/open";
import { courierEvents, courierProviders, fulfilmentGroups, orderEvents, orders, organizations, shipments, warehouses } from "../db/schema";
import { SMARTTIME_WAREHOUSE } from "../warehouse/service";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, need, type Actor } from "../auth/actor";
import { AccessDenied, canAccessOrg, staffCan } from "../auth/rbac";
import { csvRecords, toCsv } from "../lib/csv";
import { formatLkr } from "../lib/money";
import { sandboxCourierEnabled } from "../env";
import { locked, notifyShop, syncOrder, type Tx } from "../orders/service";
import { adapterFor, BookingError, type CourierKind } from "./couriers";
import { orderShipments, type ShipmentView } from "./views";
export { orderShipments, type ShipmentView };
import { GROUP_FOR, isFinal, normalizeTracking, parseEventTime, parseTrackingStatus, SHIPMENT_LABEL, TRACKING_STATUSES, trackingMove, type ShipmentStatus, type TrackingStatus } from "./shipping";

type Provider = typeof courierProviders.$inferSelect;
type Shipment = typeof shipments.$inferSelect;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---------------------------------------------------------------- courier companies (staff)

/** Couriers that can be chosen now. The sandbox courier only where it is switched on. */
export async function activeProviders(db: Db) {
  const rows = await db.select().from(courierProviders).where(eq(courierProviders.active, true)).orderBy(asc(courierProviders.name));
  return rows.filter((p) => p.kind !== "sandbox" || sandboxCourierEnabled());
}

export async function listProviders(db: Db, actor: Actor) {
  need(actor, "couriers.manage");
  const rows = await db.select({ p: courierProviders, live: sql<number>`(select count(*)::int from ${shipments} where ${shipments.providerId} = ${courierProviders.id} and ${shipments.status} not in ('delivered', 'returning', 'cancelled'))` })
    .from(courierProviders).orderBy(desc(courierProviders.active), asc(courierProviders.name));
  return rows;
}

export type ProviderInput = { name: string; code: string; trackingUrl: string | null; phone: string | null; note: string | null };

/** Adds a courier Smarttime works with. Only manual couriers: no API is connected, and no credentials are stored. */
export async function createProvider(db: Db, actor: Actor, input: ProviderInput, ctx: Ctx) {
  need(actor, "couriers.manage");
  const name = input.name.trim();
  const code = input.code.trim().toLowerCase();
  if (name.length < 2 || name.length > 60) throw new BusinessError("Enter the courier's name (2 to 60 characters).", "invalid", "name");
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(code)) throw new BusinessError("Use 2 to 40 lower-case letters, digits or dashes, e.g. city-courier.", "invalid", "code");
  const url = input.trackingUrl?.trim() || null;
  if (url && (!/^https:\/\/[^\s]+$/.test(url) || !url.includes("{tracking}") || !URL.canParse(url.replace("{tracking}", "X"))))
    throw new BusinessError("Paste the courier's tracking page address starting with https://, with {tracking} where the waybill number goes.", "invalid", "trackingUrl");
  const phone = input.phone?.trim() || null;
  if (phone && !/^\+?[0-9 ()-]{9,20}$/.test(phone)) throw new BusinessError("Enter a phone number, or leave it empty.", "invalid", "phone");
  const [dup] = await db.select({ id: courierProviders.id }).from(courierProviders).where(eq(courierProviders.code, code));
  if (dup) throw new BusinessError("Another courier already uses this short name.", "duplicate", "code");
  const [p] = await db.insert(courierProviders).values({ name, code, kind: "manual", trackingUrl: url, phone, note: input.note?.trim().slice(0, 300) || null, createdBy: actor.userId }).returning();
  await audit(db, ctx, "courier.created", { actor: actor.userId, targetType: "courier_provider", targetId: p.id, metadata: { name, code } });
  return p;
}

export async function setProviderActive(db: Db, actor: Actor, id: string, active: boolean, ctx: Ctx) {
  need(actor, "couriers.manage");
  if (!UUID.test(id)) throw new AccessDenied();
  const [p] = await db.update(courierProviders).set({ active, updatedAt: ctx.now ?? new Date() }).where(eq(courierProviders.id, id)).returning();
  if (!p) throw new BusinessError("Courier not found.", "not_found");
  await audit(db, ctx, active ? "courier.activated" : "courier.deactivated", { actor: actor.userId, targetType: "courier_provider", targetId: id });
}

// ---------------------------------------------------------------- access

/** The supplier who packs the parcel, or Smarttime staff who support orders. Parcels from Smarttime's warehouse: staff only. */
const mayShip = (actor: Actor, organizationId: string, source: "supplier" | "smarttime" = "supplier") =>
  (source === "supplier" && canAccessOrg(actor.grants, organizationId, "supplier.orders.fulfil")) || staffCan(actor.grants, "orders.support");

async function groupFor(db: Db | Tx, actor: Actor, groupId: string) {
  if (!UUID.test(groupId)) throw new AccessDenied();
  const [g] = await db.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.id, groupId));
  if (!g || !mayShip(actor, g.organizationId, g.source)) throw new AccessDenied();
  return g;
}

async function shipmentFor(db: Db | Tx, actor: Actor, shipmentId: string) {
  if (!UUID.test(shipmentId)) throw new AccessDenied();
  const [row] = await db.select({ s: shipments, org: fulfilmentGroups.organizationId, source: fulfilmentGroups.source }).from(shipments)
    .innerJoin(fulfilmentGroups, eq(fulfilmentGroups.id, shipments.groupId)).where(eq(shipments.id, shipmentId));
  if (!row || !mayShip(actor, row.org, row.source)) throw new AccessDenied();
  return row.s;
}

// ---------------------------------------------------------------- booking and handover

/**
 * Books a packed parcel with a courier: records the waybill number (the courier's, or Smarttime's own for its own riders;
 * the sandbox courier makes one up). The parcel is handed over separately (orders/service advanceGroup "dispatch").
 */
export async function bookShipment(db: Db, actor: Actor, groupId: string, input: { providerId: string; trackingNumber?: string | null }, ctx: Ctx) {
  const g = await groupFor(db, actor, groupId);
  if (!UUID.test(input.providerId)) throw new BusinessError("Choose a courier.", "invalid", "providerId");
  const [p] = await db.select().from(courierProviders).where(eq(courierProviders.id, input.providerId));
  if (!p || !p.active) throw new BusinessError("Choose a courier.", "invalid", "providerId");
  if (p.kind === "sandbox" && !sandboxCourierEnabled()) throw new BusinessError("The test courier can't be used here.", "invalid", "providerId");
  const now = ctx.now ?? new Date();
  const s = await db.transaction(async (tx) => {
    const o = await locked(tx, g.orderId);
    if (o.status === "on_hold") throw new BusinessError(`This order is on hold: ${o.holdReason ?? "ask the reseller"}.`, "on_hold");
    if (o.status === "cancelled") throw new BusinessError("This order was cancelled.", "cancelled");
    const [cur] = await tx.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.id, g.id)).for("update");
    if (!["packed", "ready_for_dispatch"].includes(cur.status)) throw new BusinessError("Pack the parcel before booking a courier.", "not_packed");
    const [live] = await tx.select({ id: shipments.id }).from(shipments).where(and(eq(shipments.groupId, g.id), sql`${shipments.status} <> 'cancelled'`));
    if (live) throw new BusinessError("This parcel is already booked. Cancel that booking first to change the courier.", "booked");
    let tracking: string;
    try { tracking = adapterFor(p.kind as CourierKind).book({ reference: o.reference, parcel: g.number, codCents: cur.codAmountCents, district: o.district, trackingNumber: input.trackingNumber }).trackingNumber; }
    catch (e) { if (e instanceof BookingError) throw new BusinessError(e.message, "invalid", "trackingNumber"); throw e; }
    const [taken] = await tx.select({ id: shipments.id }).from(shipments).where(and(eq(shipments.providerId, p.id), eq(shipments.trackingNumber, tracking), sql`${shipments.status} <> 'cancelled'`));
    if (taken) throw new BusinessError("That waybill number is already on another parcel with this courier.", "duplicate", "trackingNumber");
    const [s] = await tx.insert(shipments).values({ orderId: o.id, groupId: g.id, providerId: p.id, trackingNumber: tracking, codAmountCents: cur.codAmountCents, bookedBy: actor.userId, bookedAt: now, updatedAt: now }).returning();
    await tx.insert(courierEvents).values({ shipmentId: s.id, status: "booked", occurredAt: now, source: "system", dedupeKey: "booked", applied: true, actorUserId: actor.userId });
    await tx.insert(orderEvents).values({ orderId: o.id, groupId: g.id, type: "shipment_booked", actorUserId: actor.userId, metadata: { parcel: g.number, courier: p.name, tracking } });
    return s;
  });
  await audit(db, ctx, "shipment.booked", { actor: actor.userId, targetType: "shipment", targetId: s.id, metadata: { courier: p.code, tracking: s.trackingNumber } });
  return s;
}

/** Cancels a booking that was not handed over yet (wrong courier, wrong number). The parcel can then be booked again. */
export async function cancelBooking(db: Db, actor: Actor, shipmentId: string, reason: string, ctx: Ctx) {
  const s = await shipmentFor(db, actor, shipmentId);
  const why = reason.trim();
  if (why.length < 3 || why.length > 300) throw new BusinessError("Say why, in a few words.", "invalid", "reason");
  const now = ctx.now ?? new Date();
  await db.transaction(async (tx) => {
    await locked(tx, s.orderId);
    const [u] = await tx.update(shipments).set({ status: "cancelled", cancelledAt: now, cancelReason: why, updatedAt: now })
      .where(and(eq(shipments.id, s.id), eq(shipments.status, "booked"))).returning();
    if (!u) throw new BusinessError("Only a booking that hasn't been handed to the courier can be cancelled.", "stale");
    await tx.insert(orderEvents).values({ orderId: s.orderId, groupId: s.groupId, type: "shipment_cancelled", actorUserId: actor.userId, note: why, metadata: { tracking: s.trackingNumber } });
  });
  await audit(db, ctx, "shipment.cancelled", { actor: actor.userId, targetType: "shipment", targetId: s.id, metadata: { reason: why } });
}

// ---------------------------------------------------------------- tracking updates

export type TrackingInput = { status: TrackingStatus; occurredAt: Date; location?: string | null; note?: string | null; receivedBy?: string | null };
export type ApplyResult = "applied" | "same" | "late" | "refused" | "duplicate";

const dedupe = (e: TrackingInput) =>
  createHash("sha256").update([e.status, e.occurredAt.toISOString(), (e.location ?? "").trim().toLowerCase()].join("|")).digest("base64url").slice(0, 32);

/**
 * Records one update on a shipment and, when it is allowed and not older than the last one, moves the shipment, its
 * parcel and the order on. Runs inside the caller's transaction.
 */
async function applyUpdate(tx: Tx, shipmentId: string, e: TrackingInput, source: "manual" | "csv" | "sandbox", actorUserId: string | null, now: Date): Promise<{ result: ApplyResult; orderId: string }> {
  const [s0] = await tx.select({ orderId: shipments.orderId }).from(shipments).where(eq(shipments.id, shipmentId));
  const o = await locked(tx, s0.orderId); // order first, then the shipment: the same lock order everywhere
  const [s] = await tx.select().from(shipments).where(eq(shipments.id, shipmentId)).for("update");
  const move = s.status === "booked" || s.status === "cancelled" ? "refused" : trackingMove(s.status as ShipmentStatus, e.status);
  // People and courier reports give times to the minute; an update in the same minute as the last one isn't "older".
  const late = !!s.lastEventAt && +e.occurredAt < Math.floor(+s.lastEventAt / 60_000) * 60_000;
  const lastEventAt = s.lastEventAt && s.lastEventAt > e.occurredAt ? s.lastEventAt : e.occurredAt;
  const applied = move !== "refused" && !late;
  const [ev] = await tx.insert(courierEvents).values({
    shipmentId: s.id, status: e.status, occurredAt: e.occurredAt, location: e.location?.trim() || null, note: e.note?.trim() || null,
    source, dedupeKey: dedupe(e), applied, actorUserId,
  }).onConflictDoNothing().returning({ id: courierEvents.id });
  if (!ev) return { result: "duplicate", orderId: o.id };
  if (!applied) return { result: late ? "late" : "refused", orderId: o.id };
  if (move === "same") {
    await tx.update(shipments).set({ lastEventAt, updatedAt: now }).where(eq(shipments.id, s.id));
    return { result: "same", orderId: o.id };
  }
  const delivered = e.status === "delivered";
  await tx.update(shipments).set({
    status: e.status, lastEventAt, updatedAt: now,
    ...(delivered ? { deliveredAt: e.occurredAt, receivedBy: e.receivedBy?.trim().slice(0, 80) || null } : {}),
    ...(e.status === "failed_attempt" ? { attempts: sql`${shipments.attempts} + 1` } : {}),
  }).where(eq(shipments.id, s.id));
  const to = GROUP_FOR[e.status];
  const [g] = await tx.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.id, s.groupId));
  if (g.status !== to) {
    await tx.update(fulfilmentGroups).set({ status: to, updatedAt: now, ...(delivered ? { deliveredAt: e.occurredAt } : {}) }).where(eq(fulfilmentGroups.id, g.id));
    await tx.insert(orderEvents).values({ orderId: o.id, groupId: g.id, type: `parcel_${to}`, fromStatus: g.status, toStatus: to, actorUserId, note: e.note?.trim() || null, metadata: { parcel: g.number, source, ...(e.location ? { location: e.location } : {}) } });
  }
  await syncOrder(tx, o, actorUserId, now);
  return { result: "applied", orderId: o.id };
}

function checkUpdate(e: TrackingInput, now: Date) {
  if (!TRACKING_STATUSES.includes(e.status)) throw new BusinessError("Choose what happened.", "invalid", "status");
  if (!(e.occurredAt instanceof Date) || isNaN(+e.occurredAt)) throw new BusinessError("Enter when it happened.", "invalid", "occurredAt");
  if (+e.occurredAt > +now + 10 * 60_000) throw new BusinessError("That time is in the future.", "invalid", "occurredAt");
  if ((e.location ?? "").length > 80) throw new BusinessError("Keep the place under 80 characters.", "invalid", "location");
  if ((e.note ?? "").length > 300) throw new BusinessError("Keep the note under 300 characters.", "invalid", "note");
}

const NOTIFY: Partial<Record<TrackingStatus, [string, string, string]>> = {
  delivered: ["delivered", "was delivered", "order_delivered_seller"],
  failed_attempt: ["delivery failed", "could not be delivered. The courier may try again; call the customer to arrange it", "order_delivery_failed_seller"],
  returning: ["coming back", "is being returned to the supplier", "order_returning_seller"],
};

async function tellSeller(db: Db, orderId: string, status: TrackingStatus, note?: string | null) {
  const n = NOTIFY[status];
  if (!n) return;
  const [o] = await db.select({ ref: orders.reference, shopId: orders.shopId }).from(orders).where(eq(orders.id, orderId));
  if (o?.shopId) await notifyShop(db, o.shopId, `Order ${o.ref}: ${n[0]}`, `A parcel of order ${o.ref} ${n[1]}.${note ? `\nCourier note: ${note}` : ""}`, n[2]);
}

/** A tracking update typed in by the supplier who sent the parcel, or by Smarttime staff (e.g. from a courier's call). */
export async function recordTracking(db: Db, actor: Actor, shipmentId: string, e: TrackingInput, ctx: Ctx) {
  const s = await shipmentFor(db, actor, shipmentId);
  const now = ctx.now ?? new Date();
  checkUpdate(e, now);
  if (s.status === "booked") throw new BusinessError("Hand the parcel to the courier first.", "not_dispatched");
  if (isFinal(s.status as ShipmentStatus)) throw new BusinessError(`This shipment is closed (${SHIPMENT_LABEL[s.status as ShipmentStatus].toLowerCase()}).`, "closed");
  // A person typing an update gets told when it can't be used, and nothing is saved (unlike a courier report, whose
  // late rows are kept for the record): throwing inside the transaction rolls it back.
  const r = await db.transaction(async (tx) => {
    const res = await applyUpdate(tx, s.id, e, "manual", actor.userId, now);
    if (res.result === "refused") throw new BusinessError("That update doesn't fit where the parcel is now.", "refused", "status");
    if (res.result === "late") throw new BusinessError("A later update is already recorded. Check the time.", "late", "occurredAt");
    if (res.result === "duplicate") throw new BusinessError("This update is already recorded.", "duplicate");
    return res;
  });
  await audit(db, ctx, "shipment.tracking", { actor: actor.userId, targetType: "shipment", targetId: s.id, metadata: { status: e.status } });
  if (r.result === "applied") await tellSeller(db, r.orderId, e.status, e.note);
  return r.result;
}

/** Development only: the sandbox courier's next simulated update. */
export async function sandboxAdvance(db: Db, actor: Actor, shipmentId: string, ctx: Ctx) {
  need(actor, "orders.support");
  if (!sandboxCourierEnabled()) throw new AccessDenied();
  const s = await shipmentFor(db, actor, shipmentId);
  const [p] = await db.select().from(courierProviders).where(eq(courierProviders.id, s.providerId));
  const step = p.kind === "sandbox" ? adapterFor("sandbox").simulateNext?.(s.status) ?? null : null;
  if (!step) throw new BusinessError("The test courier has nothing more to simulate for this parcel.", "closed");
  const now = ctx.now ?? new Date();
  const e: TrackingInput = { status: step, occurredAt: now, location: "Sandbox hub (test)", note: "Simulated by the test courier", receivedBy: step === "delivered" ? "Test recipient" : null };
  const r = await db.transaction((tx) => applyUpdate(tx, s.id, e, "sandbox", actor.userId, now));
  await audit(db, ctx, "shipment.sandbox", { actor: actor.userId, targetType: "shipment", targetId: s.id, metadata: { status: step } });
  if (r.result === "applied") await tellSeller(db, r.orderId, step);
  return step;
}

// ---------------------------------------------------------------- CSV import (courier reports)

export const TRACKING_CSV_COLUMNS = ["tracking_number", "status", "occurred_at", "location", "note", "received_by"] as const;
export type ImportReport = { rows: number; applied: number; same: number; duplicate: number; late: number; refused: number; errors: { row: number; message: string }[] };
const MAX_ROWS = 2000;

/**
 * Imports a courier's tracking report for one courier. Every row is checked first; if any row is wrong nothing is
 * imported and the errors are listed. Otherwise the rows are applied oldest first, in one transaction. Repeated rows are
 * skipped; rows that arrive late or don't fit the parcel's state are kept in the history without moving it.
 */
export async function importTrackingCsv(db: Db, actor: Actor, providerId: string, text: string, ctx: Ctx): Promise<ImportReport> {
  need(actor, "orders.support");
  if (!staffCan(actor.grants, "orders.support")) throw new AccessDenied();
  if (!UUID.test(providerId)) throw new BusinessError("Choose the courier the report is from.", "invalid", "providerId");
  const [p] = await db.select().from(courierProviders).where(eq(courierProviders.id, providerId));
  if (!p) throw new BusinessError("Choose the courier the report is from.", "invalid", "providerId");
  const now = ctx.now ?? new Date();
  let parsed: ReturnType<typeof csvRecords>;
  try { parsed = csvRecords(text); } catch (e) { throw new BusinessError(`The file isn't valid CSV: ${(e as Error).message}`, "invalid", "file"); }
  const missing = ["tracking_number", "status", "occurred_at"].filter((c) => !parsed.header.includes(c));
  if (missing.length) throw new BusinessError(`The first row must name the columns. Missing: ${missing.join(", ")}.`, "invalid", "file");
  if (!parsed.records.length) throw new BusinessError("The file has no rows.", "invalid", "file");
  if (parsed.records.length > MAX_ROWS) throw new BusinessError(`At most ${MAX_ROWS} rows per file.`, "invalid", "file");

  const numbers = [...new Set(parsed.records.map((r) => normalizeTracking(r.tracking_number ?? "")).filter(Boolean))];
  const found = numbers.length ? await db.select({ id: shipments.id, tracking: shipments.trackingNumber, status: shipments.status }).from(shipments)
    .where(and(eq(shipments.providerId, p.id), inArray(shipments.trackingNumber, numbers), sql`${shipments.status} <> 'cancelled'`)) : [];
  const byNumber = new Map(found.map((f) => [f.tracking, f]));

  const errors: ImportReport["errors"] = [];
  const rows: { row: number; shipmentId: string; e: TrackingInput }[] = [];
  parsed.records.forEach((r, i) => {
    const row = i + 2; // the header is row 1
    const n = normalizeTracking(r.tracking_number ?? "");
    const sh = byNumber.get(n);
    const status = parseTrackingStatus(r.status ?? "");
    const at = parseEventTime(r.occurred_at ?? "");
    if (!n) return void errors.push({ row, message: "No waybill number." });
    if (!sh) return void errors.push({ row, message: `Waybill ${n} isn't a ${p.name} parcel on Smarttime.` });
    if (sh.status === "booked") return void errors.push({ row, message: `Waybill ${n} hasn't been handed to the courier yet.` });
    if (!status) return void errors.push({ row, message: `Unknown status "${r.status}". Use in_transit, out_for_delivery, delivered, failed or returning.` });
    if (!at) return void errors.push({ row, message: `Unreadable time "${r.occurred_at}". Use 2026-12-04 14:30 (Sri Lankan time) or an ISO time.` });
    const e: TrackingInput = { status, occurredAt: at, location: r.location || null, note: r.note || null, receivedBy: r.received_by || null };
    try { checkUpdate(e, now); } catch (err) { return void errors.push({ row, message: (err as Error).message }); }
    rows.push({ row, shipmentId: sh.id, e });
  });
  const report: ImportReport = { rows: parsed.records.length, applied: 0, same: 0, duplicate: 0, late: 0, refused: 0, errors };
  if (errors.length) return report;

  rows.sort((a, b) => +a.e.occurredAt - +b.e.occurredAt || a.row - b.row);
  const notices: { orderId: string; status: TrackingStatus; note: string | null | undefined }[] = [];
  await db.transaction(async (tx) => {
    for (const r of rows) {
      const { result, orderId } = await applyUpdate(tx, r.shipmentId, r.e, "csv", actor.userId, now);
      report[result]++;
      if (result === "applied") notices.push({ orderId, status: r.e.status, note: r.e.note });
    }
  });
  await audit(db, ctx, "shipment.csv_import", { actor: actor.userId, targetType: "courier_provider", targetId: p.id, metadata: { rows: report.rows, applied: report.applied, duplicate: report.duplicate, late: report.late, refused: report.refused } });
  for (const n of notices) await tellSeller(db, n.orderId, n.status, n.note);
  return report;
}

// ---------------------------------------------------------------- manifests (CSV for the courier's pickup)

/**
 * Parcels waiting for a courier's pickup (booked, not handed over), with what the courier needs: name, phone, address and
 * cash to collect. Staff see every supplier's; a supplier only its own. Each export is audited (it holds customer data).
 */
export async function manifestCsv(db: Db, actor: Actor, providerId: string, organizationId: string | null, ctx: Ctx) {
  if (!UUID.test(providerId)) throw new AccessDenied();
  if (organizationId ? !canAccessOrg(actor.grants, organizationId, "supplier.orders.fulfil") : !staffCan(actor.grants, "orders.support")) throw new AccessDenied();
  const [p] = await db.select().from(courierProviders).where(eq(courierProviders.id, providerId));
  if (!p) throw new AccessDenied();
  const where: SQL[] = [eq(shipments.providerId, p.id), eq(shipments.status, "booked")];
  if (organizationId) where.push(eq(fulfilmentGroups.organizationId, organizationId));
  const rows = await db.select({ s: shipments, o: orders, g: fulfilmentGroups, supplier: organizations.name })
    .from(shipments).innerJoin(fulfilmentGroups, eq(fulfilmentGroups.id, shipments.groupId)).innerJoin(orders, eq(orders.id, shipments.orderId))
    .innerJoin(organizations, eq(organizations.id, fulfilmentGroups.organizationId))
    .where(and(...where)).orderBy(asc(organizations.name), asc(shipments.bookedAt));
  const csv = toCsv([
    ["waybill", "order", "parcel", "sender", "recipient", "phone", "phone_2", "address", "city", "district", "postal_code", "cod_amount_lkr", "instructions"],
    ...rows.map(({ s, o, g, supplier }) => [s.trackingNumber, o.reference, g.number, supplier, o.customerName, o.customerPhone, o.customerPhone2, o.address, o.city, o.district, o.postalCode, (s.codAmountCents / 100).toFixed(2), o.deliveryInstructions]),
  ]);
  await audit(db, ctx, "shipment.manifest_exported", { actor: actor.userId, targetType: "courier_provider", targetId: p.id, metadata: { parcels: rows.length, organizationId } });
  return { csv, filename: `manifest-${p.code}-${new Date(ctx.now ?? Date.now()).toISOString().slice(0, 10)}.csv`, count: rows.length };
}

// ---------------------------------------------------------------- reading

export type ShipmentTab = "booked" | "on_the_way" | "problems" | "delivered" | "all";
const SHIP_TABS: Record<Exclude<ShipmentTab, "all">, ShipmentStatus[]> = {
  booked: ["booked"], on_the_way: ["dispatched", "in_transit", "out_for_delivery"], problems: ["failed_attempt", "returning"], delivered: ["delivered"],
};

/** Staff list of shipments, newest first, with counts per tab. */
export async function adminShipments(db: Db, actor: Actor, f: { tab?: ShipmentTab; providerId?: string; q?: string } = {}) {
  need(actor, "orders.read_all");
  if (!staffCan(actor.grants, "orders.read_all")) throw new AccessDenied();
  const base: SQL[] = [sql`${shipments.status} <> 'cancelled'`];
  if (f.providerId && UUID.test(f.providerId)) base.push(eq(shipments.providerId, f.providerId));
  const q = f.q?.trim();
  if (q) base.push(or(ilike(shipments.trackingNumber, `%${q.replace(/[%_\\]/g, "")}%`), ilike(orders.reference, `%${q.replace(/[%_\\]/g, "")}%`))!);
  const tab = f.tab ?? "on_the_way";
  const where = tab === "all" ? base : [...base, inArray(shipments.status, SHIP_TABS[tab])];
  const list = await db.select({ s: shipments, ref: orders.reference, orderId: orders.id, courier: courierProviders.name, supplier: organizations.name, district: orders.district, parcel: fulfilmentGroups.number })
    .from(shipments).innerJoin(orders, eq(orders.id, shipments.orderId)).innerJoin(courierProviders, eq(courierProviders.id, shipments.providerId))
    .innerJoin(fulfilmentGroups, eq(fulfilmentGroups.id, shipments.groupId)).innerJoin(organizations, eq(organizations.id, fulfilmentGroups.organizationId))
    .where(and(...where)).orderBy(desc(sql`coalesce(${shipments.lastEventAt}, ${shipments.bookedAt})`)).limit(200);
  const countRows = await db.select({ status: shipments.status, n: sql<number>`count(*)::int` }).from(shipments).innerJoin(orders, eq(orders.id, shipments.orderId))
    .where(and(...base)).groupBy(shipments.status);
  const n = (ss: ShipmentStatus[]) => countRows.filter((c) => ss.includes(c.status as ShipmentStatus)).reduce((a, c) => a + c.n, 0);
  const counts = { booked: n(SHIP_TABS.booked), on_the_way: n(SHIP_TABS.on_the_way), problems: n(SHIP_TABS.problems), delivered: n(SHIP_TABS.delivered), all: countRows.reduce((a, c) => a + c.n, 0) };
  return { list, counts };
}

/** For the waybill: the parcel, its booking and where it ships from. Supplier of the parcel or staff. */
export async function waybill(db: Db, actor: Actor, groupId: string) {
  const g = await groupFor(db, actor, groupId);
  const [o] = await db.select().from(orders).where(eq(orders.id, g.orderId));
  const [row] = await db.select({ s: shipments, p: courierProviders }).from(shipments).innerJoin(courierProviders, eq(courierProviders.id, shipments.providerId))
    .where(and(eq(shipments.groupId, g.id), sql`${shipments.status} <> 'cancelled'`));
  const [org] = await db.select({ name: organizations.name, phone: organizations.contactPhone }).from(organizations).where(eq(organizations.id, g.organizationId));
  const [from] = g.source === "smarttime"
    ? await db.select({ name: warehouses.name, district: warehouses.district }).from(warehouses).where(and(isNull(warehouses.organizationId), eq(warehouses.code, SMARTTIME_WAREHOUSE)))
    : await db.select({ name: warehouses.name, district: warehouses.district }).from(warehouses).where(eq(warehouses.organizationId, g.organizationId)).orderBy(asc(warehouses.createdAt)).limit(1);
  const [{ parcels }] = await db.select({ parcels: sql<number>`count(*)::int` }).from(fulfilmentGroups).where(and(eq(fulfilmentGroups.orderId, o.id), sql`${fulfilmentGroups.status} <> 'cancelled'`));
  return { g, o, shipment: row?.s ?? null, courier: row?.p ?? null, supplier: org, from: from ?? null, parcels, cod: formatLkr(g.codAmountCents) };
}
