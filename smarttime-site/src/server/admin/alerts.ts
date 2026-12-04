/**
 * Admin > Alerts: what Smarttime staff are told when orders come in.
 * - sale: a reseller sold something; shop name and the reseller's profit (selling price − company price).
 * - price_changed: a reseller sold at a price different from the retail price Smarttime set.
 * - order_to_approve: an order on Smarttime's own catalogue waiting for approval.
 * Every new order also waits in Admin > Orders until staff approve it.
 */
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { adminAlerts, shops } from "../db/schema";
import { need, type Actor } from "../auth/actor";
import { formatLkr } from "../lib/money";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type AlertLine = { productName: string; optionLabel: string; qty: number; priceCents: number; retailCents: number | null };

/** Writes the alerts for a newly placed order, inside the transaction that created it. */
export async function alertsForOrder(tx: Tx, o: { id: string; reference: string; shopId: string | null; channel: string }, lines: AlertLine[], resellerProfitCents: number, salesCents: number) {
  const items = lines.map((l) => `${l.qty} × ${l.productName}${l.optionLabel ? ` (${l.optionLabel})` : ""}`).join(", ");
  if (!o.shopId) {
    await tx.insert(adminAlerts).values({ kind: "order_to_approve", orderId: o.id, title: `New order ${o.reference} to approve`, body: `${items}. Total ${formatLkr(salesCents)}. Smarttime catalogue order.` });
    return;
  }
  const [shop] = await tx.select({ name: shops.name }).from(shops).where(eq(shops.id, o.shopId));
  const name = shop?.name ?? "A reseller";
  await tx.insert(adminAlerts).values({
    kind: "sale", orderId: o.id, shopId: o.shopId, amountCents: resellerProfitCents,
    title: `${name} sold: profit ${formatLkr(resellerProfitCents)}`,
    body: `Order ${o.reference} (${o.channel}): ${items}. Sales ${formatLkr(salesCents)}. Waiting for your approval.`,
  });
  const changed = lines.filter((l) => l.retailCents !== null && l.priceCents !== l.retailCents);
  if (changed.length) {
    const detail = changed.map((l) => `${l.productName}${l.optionLabel ? ` (${l.optionLabel})` : ""}: sold at ${formatLkr(l.priceCents)}, retail price ${formatLkr(l.retailCents!)} (${l.priceCents > l.retailCents! ? "+" : "−"}${formatLkr(Math.abs(l.priceCents - l.retailCents!))})`).join("\n");
    const up = changed.some((l) => l.priceCents > l.retailCents!), down = changed.some((l) => l.priceCents < l.retailCents!);
    await tx.insert(adminAlerts).values({
      kind: "price_changed", orderId: o.id, shopId: o.shopId,
      title: `${name} ${up && !down ? "raised" : down && !up ? "lowered" : "changed"} the price`,
      body: `Order ${o.reference}:\n${detail}`,
    });
  }
}

export async function listAlerts(db: Db, actor: Actor, opts: { unreadOnly?: boolean; limit?: number } = {}) {
  need(actor, "orders.read_all");
  return db.select({ a: adminAlerts, shopName: shops.name }).from(adminAlerts).leftJoin(shops, eq(shops.id, adminAlerts.shopId))
    .where(opts.unreadOnly ? isNull(adminAlerts.readAt) : undefined)
    .orderBy(desc(adminAlerts.createdAt)).limit(opts.limit ?? 200);
}

export async function unreadAlertCount(db: Db) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(adminAlerts).where(isNull(adminAlerts.readAt));
  return r?.n ?? 0;
}

export async function markAlertsRead(db: Db, actor: Actor, id?: string) {
  need(actor, "orders.read_all");
  await db.update(adminAlerts).set({ readAt: new Date() }).where(and(isNull(adminAlerts.readAt), id ? eq(adminAlerts.id, id) : undefined));
}
