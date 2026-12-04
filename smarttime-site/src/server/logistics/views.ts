/** Reading shipments for an order. Kept apart from the services so the order service can use it without a circular import. */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { courierEvents, courierProviders, shipments } from "../db/schema";
import type { CourierKind } from "./couriers";
import type { ShipmentStatus } from "./shipping";

type Reader = Pick<Db, "select">;

export type ShipmentView = {
  id: string; groupId: string; status: ShipmentStatus; trackingNumber: string; courier: string; courierKind: CourierKind; trackingUrl: string | null;
  courierPhone: string | null; attempts: number; receivedBy: string | null; bookedAt: Date; dispatchedAt: Date | null; deliveredAt: Date | null;
  events: { status: ShipmentStatus; occurredAt: Date; location: string | null; note: string | null; source: string; applied: boolean }[];
};

/** The live (not cancelled) shipment of each parcel of an order, with its tracking history. */
export async function orderShipments(db: Reader, orderId: string): Promise<ShipmentView[]> {
  const rows = await db.select({ s: shipments, p: courierProviders }).from(shipments).innerJoin(courierProviders, eq(courierProviders.id, shipments.providerId))
    .where(and(eq(shipments.orderId, orderId), sql`${shipments.status} <> 'cancelled'`));
  if (!rows.length) return [];
  const evs = await db.select().from(courierEvents).where(inArray(courierEvents.shipmentId, rows.map((r) => r.s.id)))// To the minute, then as recorded: updates typed in carry no seconds and must not jump ahead of ones made the same minute.
    .orderBy(sql`date_trunc('minute', ${courierEvents.occurredAt})`, asc(courierEvents.id));
  return rows.map(({ s, p }) => ({
    id: s.id, groupId: s.groupId, status: s.status as ShipmentStatus, trackingNumber: s.trackingNumber, courier: p.name, courierKind: p.kind as CourierKind,
    trackingUrl: p.trackingUrl, courierPhone: p.phone, attempts: s.attempts, receivedBy: s.receivedBy, bookedAt: s.bookedAt, dispatchedAt: s.dispatchedAt, deliveredAt: s.deliveredAt,
    events: evs.filter((e) => e.shipmentId === s.id).map((e) => ({ status: e.status as ShipmentStatus, occurredAt: e.occurredAt, location: e.location, note: e.note, source: e.source, applied: e.applied })),
  }));
}

