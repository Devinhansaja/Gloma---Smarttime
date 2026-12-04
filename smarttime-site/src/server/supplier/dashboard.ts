/**
 * Supplier dashboard figures: what they have added, what has sold and what Smarttime owes them for it.
 * "Earnings" are the supplier's own price × quantity (what Smarttime pays them). Their real profit also depends on their
 * own costs, which the platform does not know, so it is never shown as profit.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { fulfilmentGroups, orderItems, orders, products } from "../db/schema";

/** Orders that reached the customer. */
export const SOLD = ["delivered", "completed"] as const;
/** Orders on their way to the customer (not yet sold, not cancelled or returned). */
export const IN_PROGRESS = ["pending_confirmation", "confirmed", "stock_reserved", "processing", "packed", "ready_for_dispatch", "dispatched", "in_transit", "out_for_delivery", "on_hold"] as const;

const list = (xs: readonly string[]) => sql.join(xs.map((x) => sql`${x}`), sql`, `);

export async function supplierDashboard(db: Db, organizationId: string) {
  const sold = sql`${orders.status} in (${list(SOLD)})`;
  const going = sql`${orders.status} in (${list(IN_PROGRESS)})`;
  const [byProduct, counts] = await Promise.all([
    db.select({
      productId: orderItems.productId,
      name: sql<string>`max(${orderItems.productName})`,
      soldUnits: sql<number>`coalesce(sum(${orderItems.qty}) filter (where ${sold}), 0)::int`,
      soldCents: sql<number>`coalesce(sum(${orderItems.qty} * ${orderItems.unitCostCents}) filter (where ${sold}), 0)::bigint`,
      goingUnits: sql<number>`coalesce(sum(${orderItems.qty}) filter (where ${going}), 0)::int`,
      goingCents: sql<number>`coalesce(sum(${orderItems.qty} * ${orderItems.unitCostCents}) filter (where ${going}), 0)::bigint`,
      lastAt: sql<Date>`max(${orders.placedAt})`.mapWith(orders.placedAt),
    }).from(orderItems)
      .innerJoin(fulfilmentGroups, eq(fulfilmentGroups.id, orderItems.groupId))
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(fulfilmentGroups.organizationId, organizationId), sql`(${sold} or ${going})`))
      .groupBy(orderItems.productId)
      .orderBy(desc(sql`coalesce(sum(${orderItems.qty} * ${orderItems.unitCostCents}) filter (where ${sold}), 0)`), desc(sql`max(${orders.placedAt})`))
      .limit(50),
    db.select({ status: products.status, n: sql<number>`count(*)::int` }).from(products).where(eq(products.organizationId, organizationId)).groupBy(products.status),
  ]);
  const rows = byProduct.map((r) => ({ ...r, soldCents: Number(r.soldCents), goingCents: Number(r.goingCents) }));
  return {
    counts: Object.fromEntries(counts.map((r) => [r.status, r.n])) as Record<string, number>,
    rows,
    totals: rows.reduce((t, r) => ({ soldUnits: t.soldUnits + r.soldUnits, soldCents: t.soldCents + r.soldCents, goingUnits: t.goingUnits + r.goingUnits, goingCents: t.goingCents + r.goingCents }),
      { soldUnits: 0, soldCents: 0, goingUnits: 0, goingCents: 0 }),
  };
}
