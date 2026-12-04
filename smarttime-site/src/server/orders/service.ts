/**
 * Orders: checkout, manual orders, confirmation with stock reservation, cancellation, hold, and the supplier's
 * picking → packing → dispatch steps. Every price is worked out here from the database; the browser's figures are
 * only compared, never used. Each change runs in one transaction with the order row locked, and writes an entry to
 * the append-only order history.
 *
 * Stock: confirming an order reserves its units (inventory_balances.reserved, guarded so it can never exceed what is
 * on hand); cancelling before dispatch releases them; dispatch removes them from stock exactly once and writes a
 * `dispatch` stock movement.
 */
import { createHmac, randomInt } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/open";
import {
  courierEvents, courierProviders, fulfilmentGroups, inventoryBalances, orderEvents, orderFinancials, orderItems, orders, organizations, platformSettings, productVariants, products,
  shipments, shops, stockMovements, stockReservations, userRoles, users, warehouses,
} from "../db/schema";
import { audit, queueEmail, type Ctx } from "../auth/service";
import { BusinessError, need, needOrg, type Actor } from "../auth/actor";
import { AccessDenied, canAccessOrg, canAccessShop, staffCan } from "../auth/rbac";
import { sha256 } from "../lib/crypto";
import { formatLkr } from "../lib/money";
import { checkSellingPrice, lowestSellingPrice } from "../pricing/engine";
import { marketplaceCatalogue, shopCatalogue, type Sellable, type SellableVariant } from "../marketplace/service";
import { orderFigures } from "./figures";
import { aggregate, anyDispatched, canOrder, GROUP_STEP, type Channel, type GroupAction, type GroupStatus, type OrderStatus } from "./machine";
import type { CustomerInput } from "./validation";
import { orderShipments } from "../logistics/views";
import { trackingLink } from "../logistics/shipping";
import { alertsForOrder } from "../admin/alerts";
import { SMARTTIME_WAREHOUSE } from "../warehouse/service";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Order = typeof orders.$inferSelect;
const MAX_LINES = 20, MAX_QTY = 20;

// ---------------------------------------------------------------- settings

export const SETTING = { deliveryCost: "delivery.cost_cents", deliveryCharge: "delivery.customer_charge_cents" } as const;
export type DeliverySettings = { costCents: number | null; chargeCents: number | null };

/** Courier cost per parcel and the delivery charge per order. Both must be set by Smarttime before orders can be placed. */
export async function deliverySettings(db: Db | Tx): Promise<DeliverySettings> {
  const rows = await db.select().from(platformSettings).where(inArray(platformSettings.key, [SETTING.deliveryCost, SETTING.deliveryCharge]));
  const get = (k: string) => { const v = rows.find((r) => r.key === k)?.value; return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null; };
  return { costCents: get(SETTING.deliveryCost), chargeCents: get(SETTING.deliveryCharge) };
}

export async function setDeliverySettings(db: Db, actor: Actor, s: { costCents: number; chargeCents: number }, ctx: Ctx) {
  need(actor, "settings.manage");
  for (const [k, v] of [["costCents", s.costCents], ["chargeCents", s.chargeCents]] as const) {
    if (!Number.isSafeInteger(v) || v < 0 || v > 10_000_000) throw new BusinessError("Enter an amount in rupees, 0 or more.", "invalid", k);
  }
  const before = await deliverySettings(db);
  const now = ctx.now ?? new Date();
  for (const [key, value] of [[SETTING.deliveryCost, s.costCents], [SETTING.deliveryCharge, s.chargeCents]] as const) {
    await db.insert(platformSettings).values({ key, value, updatedBy: actor.userId, updatedAt: now })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: actor.userId, updatedAt: now } });
  }
  await audit(db, ctx, "settings.delivery_updated", { actor: actor.userId, metadata: { before, after: s } });
}

async function openSettings(db: Db | Tx) {
  const s = await deliverySettings(db);
  if (s.costCents === null || s.chargeCents === null) throw new BusinessError("Ordering isn't open yet. Please try again later.", "ordering_closed");
  return { costCents: s.costCents, chargeCents: s.chargeCents };
}

// ---------------------------------------------------------------- references and customer keys

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no 0/O, 1/I/L or U, so references read clearly over the phone
const newReference = () => "ST-" + Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** The key in the customer's order-page link. Derived from the checkout's idempotency key, so a retried checkout gets the same link. */
export const orderAccessKey = (secret: Buffer, idempotencyKey: string) => createHmac("sha256", secret).update("order-access:" + idempotencyKey).digest("base64url").slice(0, 32);

// ---------------------------------------------------------------- pricing a cart

export type CartLineInput = { shop: string | null; variantId: string; qty: number; shownCents?: number };
export type PricedLine = CartLineInput & {
  ok: boolean;
  problem: null | "unavailable" | "out_of_stock" | "not_enough" | "price_changed";
  priceCents: number | null; available: number;
  shopId: string | null; listingId: string | null;
  product: Sellable | null; variant: SellableVariant | null;
};

/** Prices every line from the database: the seller's listing price in a shop, the suggested retail price in Smarttime's catalogue. */
export async function priceLines(db: Db, lines: readonly CartLineInput[]): Promise<PricedLine[]> {
  if (!lines.length) throw new BusinessError("Your cart is empty.", "empty");
  if (lines.length > MAX_LINES) throw new BusinessError(`An order can have up to ${MAX_LINES} products.`, "too_many");
  for (const l of lines) {
    if (!/^[0-9a-f-]{36}$/.test(l.variantId) || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) throw new BusinessError("Your cart has an item we couldn't read. Remove it and add it again.", "invalid");
    if (l.shop !== null && !/^[a-z0-9-]{3,40}$/.test(l.shop)) throw new BusinessError("Your cart has an item we couldn't read. Remove it and add it again.", "invalid");
  }
  const handles = [...new Set(lines.map((l) => l.shop).filter((h): h is string => !!h))];
  const shopRows = handles.length ? await db.select().from(shops).where(and(inArray(shops.handle, handles), eq(shops.status, "approved"))) : [];
  const catalogues = new Map(await Promise.all(shopRows.map(async (s) => [s.handle, { shop: s, entries: await shopCatalogue(db, s.id) }] as const)));
  const ownVariants = lines.filter((l) => l.shop === null).map((l) => l.variantId);
  const ownProducts = ownVariants.length ? await db.select({ productId: productVariants.productId }).from(productVariants).where(inArray(productVariants.id, ownVariants)) : [];
  const own = ownProducts.length ? await marketplaceCatalogue(db, { productIds: [...new Set(ownProducts.map((p) => p.productId))] }) : [];

  return lines.map((l) => {
    const none = { ...l, ok: false, problem: "unavailable" as const, priceCents: null, available: 0, shopId: null, listingId: null, product: null, variant: null };
    let product: Sellable | undefined, variant: SellableVariant | undefined, price: number | undefined, shopId: string | null = null, listingId: string | null = null;
    if (l.shop) {
      const c = catalogues.get(l.shop);
      const e = c?.entries.find((x) => x.product.variants.some((v) => v.id === l.variantId));
      if (!c || !e) return none;
      product = e.product; variant = e.product.variants.find((v) => v.id === l.variantId); price = e.prices.get(l.variantId);
      shopId = c.shop.id; listingId = e.listing.id;
    } else {
      product = own.find((p) => p.variants.some((v) => v.id === l.variantId));
      variant = product?.variants.find((v) => v.id === l.variantId);
      price = variant?.recommendedCents ?? undefined;
    }
    if (!product || !variant || price === undefined || variant.smartCents === null) return none;
    const problem = variant.stock <= 0 ? "out_of_stock" as const : variant.stock < l.qty ? "not_enough" as const
      : l.shownCents !== undefined && l.shownCents !== price ? "price_changed" as const : null;
    return { ...l, ok: problem === null, problem, priceCents: price, available: Math.max(0, variant.stock), shopId, listingId, product, variant };
  });
}

/** Thrown when the cart no longer matches what is for sale; carries the fresh prices so the shopper can review them. */
export class CartChanged extends BusinessError {
  constructor(readonly lines: PricedLine[]) { super("Some items in your cart have changed. Please check them and place the order again.", "cart_changed"); }
}

// ---------------------------------------------------------------- creating orders

type NewOrder = {
  shopId: string | null; channel: Channel; customer: CustomerInput; sellerNote?: string | null;
  lines: { product: Sellable; variant: SellableVariant; qty: number; priceCents: number; listingId: string | null }[];
  idempotencyKey: string; tokenHash: string; createdBy: string | null;
  delivery: { costCents: number; chargeCents: number };
};

async function insertOrder(tx: Tx, o: NewOrder, now: Date): Promise<Order> {
  let reference = newReference();
  for (let i = 0; i < 5; i++) {
    const [taken] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.reference, reference));
    if (!taken) break;
    reference = newReference();
  }
  const orgs = [...new Set(o.lines.map((l) => l.product.organizationId))];
  const figures = orderFigures(o.lines.map((l) => ({ qty: l.qty, priceCents: l.priceCents, costCents: l.variant.costCents, smartCents: l.variant.smartCents! })), {
    seller: o.shopId !== null, parcels: orgs.length, deliveryCostCents: o.delivery.costCents, deliveryChargeCents: o.delivery.chargeCents,
  });
  const total = figures.salesCents + figures.deliveryChargeCents;
  const [order] = await tx.insert(orders).values({
    reference, shopId: o.shopId, channel: o.channel, status: "pending_confirmation", paymentMethod: "cod", paymentStatus: "pending_payment",
    ...o.customer, sellerNote: o.sellerNote ?? null,
    itemsCents: figures.salesCents, deliveryChargeCents: figures.deliveryChargeCents, totalCents: total, codAmountCents: total,
    idempotencyKey: o.idempotencyKey, accessTokenHash: o.tokenHash, createdBy: o.createdBy, placedAt: now, updatedAt: now,
  }).returning();
  const groups = await tx.insert(fulfilmentGroups).values(orgs.map((org, i) => ({
    orderId: order.id, organizationId: org, number: i + 1,
    codAmountCents: o.lines.filter((l) => l.product.organizationId === org).reduce((s, l) => s + l.priceCents * l.qty, 0) + (i === 0 ? figures.deliveryChargeCents : 0),
  }))).returning();
  await tx.insert(orderItems).values(o.lines.map((l) => ({
    orderId: order.id, groupId: groups.find((g) => g.organizationId === l.product.organizationId)!.id,
    productId: l.product.id, variantId: l.variant.id, listingId: l.listingId,
    productName: l.product.name, optionLabel: l.variant.optionLabel, sku: l.variant.sku, qty: l.qty,
    unitPriceCents: l.priceCents, unitCostCents: l.variant.costCents, unitSmartCents: l.variant.smartCents!,
    pricingRuleId: null, // prices are set per variant by an admin; the column stays for orders placed under the old rules
  })));
  await tx.insert(orderFinancials).values({ orderId: order.id, ...figures });
  await tx.insert(orderEvents).values({ orderId: order.id, type: "placed", toStatus: "pending_confirmation", actorUserId: o.createdBy, metadata: { channel: o.channel } });
  await alertsForOrder(tx, order, o.lines.map((l) => ({ productName: l.product.name, optionLabel: l.variant.optionLabel, qty: l.qty, priceCents: l.priceCents, retailCents: l.variant.recommendedCents })),
    figures.sellerGrossCents, figures.salesCents);
  return order;
}

/**
 * A shopper's checkout. One order per shop (and one for Smarttime's own catalogue), created together.
 * Sending the same idempotency key again returns the orders already created instead of new ones.
 */
export async function placeCheckout(db: Db, input: { lines: CartLineInput[]; customer: CustomerInput; idempotencyKey: string }, secret: Buffer, ctx: Ctx) {
  const delivery = await openSettings(db);
  const key = orderAccessKey(secret, input.idempotencyKey);
  const tokenHash = sha256(key);
  const already = async () => {
    const found = await db.select().from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey));
    return found.length && found.every((o) => o.accessTokenHash === tokenHash) ? { key, references: found.map((o) => o.reference), orderIds: found.map((o) => o.id) } : null;
  };
  const prior = await already();
  if (prior) return prior;
  const priced = await priceLines(db, input.lines);
  if (priced.some((l) => !l.ok)) throw new CartChanged(priced);
  const sources = [...new Set(priced.map((l) => l.shopId ?? "smarttime"))];
  const now = ctx.now ?? new Date();
  let created: Order[];
  try {
    created = await db.transaction(async (tx) => {
      const out: Order[] = [];
      for (const src of sources) {
        const lines = priced.filter((l) => (l.shopId ?? "smarttime") === src);
        out.push(await insertOrder(tx, {
          shopId: src === "smarttime" ? null : src, channel: src === "smarttime" ? "marketplace" : "shop", customer: input.customer,
          lines: lines.map((l) => ({ product: l.product!, variant: l.variant!, qty: l.qty, priceCents: l.priceCents!, listingId: l.listingId })),
          idempotencyKey: input.idempotencyKey, tokenHash, createdBy: null, delivery,
        }, now));
      }
      return out;
    });
  } catch (e) {
    const again = await already(); // the same checkout submitted twice at the same moment
    if (again) return again;
    throw e;
  }
  for (const o of created) {
    await audit(db, ctx, "order.placed", { targetType: "order", targetId: o.id, metadata: { reference: o.reference, channel: o.channel } });
    if (o.shopId) await notifyShop(db, o.shopId, `New order ${o.reference} to confirm`, `A customer placed order ${o.reference} (${formatLkr(o.totalCents)}, cash on delivery) in your shop.\nSmarttime checks and approves it, then it is packed and sent. Follow it in the Reseller hub: Orders.`, "order_new_seller");
  }
  return { key, references: created.map((o) => o.reference), orderIds: created.map((o) => o.id) };
}

/**
 * An order a reseller took on Facebook, WhatsApp, by phone or in person. Like every order it waits for Smarttime to
 * approve it (Admin > Orders); if there isn't enough stock for it now, nothing is created.
 */
export async function createManualOrder(db: Db, actor: Actor, shopId: string, input: {
  channel: Channel; customer: CustomerInput; sellerNote: string | null; idempotencyKey: string; lines: { variantId: string; qty: number; priceCents: number }[];
}, secret: Buffer, ctx: Ctx) {
  if (!canAccessShop(actor.grants, shopId, "seller.orders.manage")) throw new AccessDenied();
  const [shop] = await db.select().from(shops).where(eq(shops.id, shopId));
  if (!shop) throw new AccessDenied();
  if (shop.status !== "approved") throw new BusinessError("Your shop needs to be approved by Smarttime before you can take orders.", "shop_not_approved");
  const [prior] = await db.select().from(orders).where(and(eq(orders.idempotencyKey, input.idempotencyKey), eq(orders.shopId, shopId)));
  if (prior) return prior;
  const delivery = await openSettings(db);
  if (!input.lines.length) throw new BusinessError("Add at least one product.", "empty", "lines");
  if (input.lines.length > MAX_LINES) throw new BusinessError(`An order can have up to ${MAX_LINES} products.`, "too_many", "lines");
  const entries = await shopCatalogue(db, shopId);
  const lines = input.lines.map((l) => {
    const e = entries.find((x) => x.product.variants.some((v) => v.id === l.variantId));
    const v = e?.product.variants.find((x) => x.id === l.variantId);
    if (!e || !v || v.smartCents === null) throw new BusinessError("One of the products is no longer available in your shop.", "unavailable", "lines");
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) throw new BusinessError(`Quantities are 1 to ${MAX_QTY}.`, "invalid", "lines");
    const c = checkSellingPrice(l.priceCents, v.smartCents, v.minPriceCents);
    if (!c.ok) throw new BusinessError(c.reason === "below_minimum" ? `The lowest price for ${e.product.name} is ${formatLkr(c.minimum!)}.` : "Check the selling prices.", "price", "lines");
    if (v.stock < l.qty) throw new BusinessError(`Not enough stock of ${e.product.name}${v.optionLabel ? ` (${v.optionLabel})` : ""}: ${Math.max(0, v.stock)} available.`, "out_of_stock", "lines");
    return { product: e.product, variant: v, qty: l.qty, priceCents: l.priceCents, listingId: e.listing.id };
  });
  const now = ctx.now ?? new Date();
  const order = await db.transaction((tx) => insertOrder(tx, {
    shopId, channel: input.channel, customer: input.customer, sellerNote: input.sellerNote, lines,
    idempotencyKey: input.idempotencyKey, tokenHash: sha256(orderAccessKey(secret, input.idempotencyKey)), createdBy: actor.userId, delivery,
  }, now));
  await audit(db, ctx, "order.created_manual", { actor: actor.userId, targetType: "order", targetId: order.id, metadata: { reference: order.reference, channel: order.channel } });
  return order;
}

// ---------------------------------------------------------------- stock

class StockProblem extends Error {
  constructor(message: string, readonly code: "out_of_stock" | "unavailable") { super(message); }
}

export type Source = "supplier" | "smarttime";

/**
 * Reserves every line of the order, all or nothing. Each parcel takes its stock from where Smarttime chose when
 * approving: the supplier's warehouses (most free stock first) or Smarttime's own warehouse.
 */
async function reserve(tx: Tx, orderId: string, now: Date, sources: Readonly<Record<string, Source>> = {}) {
  const sourceOf = (groupId: string): Source => sources[groupId] === "smarttime" ? "smarttime" : "supplier";
  const items = await tx.select({ i: orderItems, active: productVariants.active, productStatus: products.status, orgStatus: organizations.status, org: productVariants.organizationId, dispatchDays: products.dispatchDays })
    .from(orderItems)
    .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
    .innerJoin(products, eq(products.id, orderItems.productId))
    .innerJoin(organizations, eq(organizations.id, productVariants.organizationId))
    .where(eq(orderItems.orderId, orderId));
  for (const { i, active, productStatus, orgStatus, org } of items) {
    if (!active || productStatus !== "approved" || orgStatus !== "approved") throw new StockProblem(`${i.productName} is no longer available.`, "unavailable");
    const fromSmarttime = sourceOf(i.groupId) === "smarttime";
    const places = await tx.select({ warehouseId: inventoryBalances.warehouseId, free: sql<number>`${inventoryBalances.onHand} - ${inventoryBalances.reserved}` })
      .from(inventoryBalances).innerJoin(warehouses, eq(warehouses.id, inventoryBalances.warehouseId))
      .where(and(eq(inventoryBalances.variantId, i.variantId), eq(warehouses.active, true),
        fromSmarttime ? and(isNull(warehouses.organizationId), eq(warehouses.code, SMARTTIME_WAREHOUSE)) : eq(warehouses.organizationId, org)))
      .orderBy(desc(sql`${inventoryBalances.onHand} - ${inventoryBalances.reserved}`));
    let left = i.qty;
    for (const p of places) {
      const take = Math.min(left, Number(p.free));
      if (take <= 0) break;
      const [ok] = await tx.update(inventoryBalances).set({ reserved: sql`${inventoryBalances.reserved} + ${take}`, updatedAt: now })
        .where(and(eq(inventoryBalances.variantId, i.variantId), eq(inventoryBalances.warehouseId, p.warehouseId), sql`${inventoryBalances.onHand} - ${inventoryBalances.reserved} >= ${take}`))
        .returning({ reserved: inventoryBalances.reserved });
      if (!ok) break; // taken by another order a moment ago
      await tx.insert(stockReservations).values({ orderItemId: i.id, variantId: i.variantId, warehouseId: p.warehouseId, qty: take, createdAt: now });
      left -= take;
      if (!left) break;
    }
    if (left > 0) throw new StockProblem(`Not enough stock of ${i.productName}${i.optionLabel ? ` (${i.optionLabel})` : ""} ${fromSmarttime ? "in Smarttime's warehouse" : "at the supplier"}: ${i.qty - left} of ${i.qty} available.`, "out_of_stock");
  }
  // Dispatch target per parcel: the slowest product's dispatch days, only when every product in it has one.
  const groups = await tx.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.orderId, orderId));
  for (const g of groups) {
    const days = items.filter((x) => x.i.groupId === g.id).map((x) => x.dispatchDays);
    const dueBy = days.length && days.every((d) => d !== null) ? new Date(now.getTime() + Math.max(...(days as number[])) * 86_400_000) : null;
    await tx.update(fulfilmentGroups).set({ status: "stock_reserved", source: sourceOf(g.id), reservedAt: now, dueBy, updatedAt: now }).where(eq(fulfilmentGroups.id, g.id));
  }
}

/** Gives back every active reservation of the order. */
async function release(tx: Tx, orderId: string, now: Date) {
  const rs = await tx.select({ r: stockReservations }).from(stockReservations).innerJoin(orderItems, eq(orderItems.id, stockReservations.orderItemId))
    .where(and(eq(orderItems.orderId, orderId), eq(stockReservations.status, "active")));
  for (const { r } of rs) {
    const [ok] = await tx.update(inventoryBalances).set({ reserved: sql`${inventoryBalances.reserved} - ${r.qty}`, updatedAt: now })
      .where(and(eq(inventoryBalances.variantId, r.variantId), eq(inventoryBalances.warehouseId, r.warehouseId), sql`${inventoryBalances.reserved} >= ${r.qty}`))
      .returning({ reserved: inventoryBalances.reserved });
    if (!ok) throw new Error(`Reserved stock is out of step for reservation ${r.id}`);
    await tx.update(stockReservations).set({ status: "released", closedAt: now }).where(eq(stockReservations.id, r.id));
  }
}

/** Takes a dispatched parcel's units off the shelf: on hand and reserved both go down, once, with a stock movement. */
async function consume(tx: Tx, groupId: string, reference: string, actorUserId: string, now: Date) {
  const rs = await tx.select({ r: stockReservations }).from(stockReservations).innerJoin(orderItems, eq(orderItems.id, stockReservations.orderItemId))
    .where(and(eq(orderItems.groupId, groupId), eq(stockReservations.status, "active")));
  for (const { r } of rs) {
    const [row] = await tx.update(inventoryBalances)
      .set({ onHand: sql`${inventoryBalances.onHand} - ${r.qty}`, reserved: sql`${inventoryBalances.reserved} - ${r.qty}`, updatedAt: now })
      .where(and(eq(inventoryBalances.variantId, r.variantId), eq(inventoryBalances.warehouseId, r.warehouseId), sql`${inventoryBalances.reserved} >= ${r.qty}`))
      .returning({ onHand: inventoryBalances.onHand });
    if (!row) throw new Error(`Reserved stock is out of step for reservation ${r.id}`);
    await tx.insert(stockMovements).values({ variantId: r.variantId, warehouseId: r.warehouseId, delta: -r.qty, balanceAfter: row.onHand, reason: "dispatch", note: `Order ${reference}`, actorUserId, createdAt: now });
    await tx.update(stockReservations).set({ status: "consumed", closedAt: now }).where(eq(stockReservations.id, r.id));
  }
}

async function confirmed(tx: Tx, o: Order, actorUserId: string, now: Date) {
  const [u] = await tx.update(orders).set({ status: "stock_reserved", heldFrom: null, confirmedAt: now, paymentStatus: "cod_awaiting_collection", updatedAt: now })
    .where(eq(orders.id, o.id)).returning();
  await tx.insert(orderEvents).values([
    { orderId: o.id, type: "confirmed", fromStatus: o.status, toStatus: "confirmed", actorUserId },
    { orderId: o.id, type: "stock_reserved", fromStatus: "confirmed", toStatus: "stock_reserved", actorUserId },
  ]);
  return u;
}

// ---------------------------------------------------------------- access

type Mode = "read" | "manage";
/** Shop orders: that shop's seller, or Smarttime staff. Smarttime's own orders: staff only. */
function mayAct(actor: Actor, o: Pick<Order, "shopId">, mode: Mode) {
  const staff = staffCan(actor.grants, mode === "read" ? "orders.read_all" : "orders.support");
  return staff || (o.shopId !== null && canAccessShop(actor.grants, o.shopId, "seller.orders.manage"));
}

export async function locked(tx: Tx, orderId: string) {
  const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!o) throw new BusinessError("Order not found.", "not_found");
  return o;
}

async function orderFor(db: Db, actor: Actor, orderId: string, mode: Mode) {
  if (!/^[0-9a-f-]{36}$/.test(orderId)) throw new AccessDenied();
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!o || !mayAct(actor, o, mode)) throw new AccessDenied();
  return o;
}

const supplierOf = async (db: Db | Tx, actor: Actor, orderId: string) => {
  const gs = await db.select({ org: fulfilmentGroups.organizationId }).from(fulfilmentGroups).where(eq(fulfilmentGroups.orderId, orderId));
  return gs.some((g) => canAccessOrg(actor.grants, g.org, "supplier.orders.fulfil"));
};

export const groupStatuses = async (tx: Tx, orderId: string) =>
  (await tx.select({ s: fulfilmentGroups.status }).from(fulfilmentGroups).where(eq(fulfilmentGroups.orderId, orderId))).map((g) => g.s as GroupStatus);

/**
 * Brings the order's status in line with its parcels (and, for cash on delivery, marks the cash as collected by the
 * courier once every parcel is delivered). Call inside the transaction that changed a parcel, with the order locked.
 */
export async function syncOrder(tx: Tx, o: Order, actorUserId: string | null, now: Date) {
  const next = aggregate(await groupStatuses(tx, o.id));
  if (next === o.status) return next;
  const paid = next === "delivered" && o.paymentMethod === "cod" && o.paymentStatus === "cod_awaiting_collection";
  await tx.update(orders).set({ status: next, updatedAt: now, ...(paid ? { paymentStatus: "cod_collected" as const } : {}) }).where(eq(orders.id, o.id));
  await tx.insert(orderEvents).values({ orderId: o.id, type: "status_changed", fromStatus: o.status, toStatus: next, actorUserId });
  if (paid) await tx.insert(orderEvents).values({ orderId: o.id, type: "payment_status_changed", fromStatus: o.paymentStatus, toStatus: "cod_collected", actorUserId, note: "Cash collected by the courier. Smarttime reconciles it when the courier pays it over." });
  return next;
}

// ---------------------------------------------------------------- order actions (seller or staff)

/**
 * Smarttime approves the order and reserves its stock. For each parcel staff choose who ships it: the supplier
 * (default) or Smarttime from its own warehouse. With too little stock the order becomes "out of stock" and can be
 * approved again later (perhaps from the other place). Resellers can't approve orders.
 */
export async function confirmOrder(db: Db, actor: Actor, orderId: string, ctx: Ctx, sources: Readonly<Record<string, Source>> = {}) {
  const o = await orderFor(db, actor, orderId, "manage");
  if (!staffCan(actor.grants, "orders.support")) throw new BusinessError("Smarttime approves orders. You'll see it move on here once it's approved.", "staff_only");
  const now = ctx.now ?? new Date();
  try {
    await db.transaction(async (tx) => {
      const cur = await locked(tx, o.id);
      if (!canOrder("confirm", cur.status as OrderStatus)) throw new BusinessError(cur.status === "cancelled" ? "This order was cancelled." : "This order is already confirmed.", "stale");
      await reserve(tx, cur.id, now, sources);
      await confirmed(tx, cur, actor.userId, now);
    });
  } catch (e) {
    if (!(e instanceof StockProblem)) throw e;
    await db.transaction(async (tx) => {
      const cur = await locked(tx, o.id);
      if (!canOrder("confirm", cur.status as OrderStatus)) return;
      await tx.update(orders).set({ status: "out_of_stock", updatedAt: now }).where(eq(orders.id, cur.id));
      await tx.insert(orderEvents).values({ orderId: cur.id, type: "out_of_stock", fromStatus: cur.status, toStatus: "out_of_stock", actorUserId: actor.userId, note: e.message });
    });
    await audit(db, ctx, "order.out_of_stock", { actor: actor.userId, targetType: "order", targetId: o.id });
    throw new BusinessError(`${e.message} The order is marked out of stock: confirm it again when stock arrives, or cancel it.`, "out_of_stock");
  }
  await audit(db, ctx, "order.confirmed", { actor: actor.userId, targetType: "order", targetId: o.id, metadata: { sources } });
  await notifySuppliers(db, o.id);
  if (o.shopId) await notifyShop(db, o.shopId, `Order ${o.reference} is approved`, `Smarttime approved order ${o.reference}. It is being packed for the courier.`, "order_approved_seller");
}

/** Cancels an order that hasn't left any warehouse, and gives its reserved stock back. */
export async function cancelOrder(db: Db, actor: Actor, orderId: string, reason: string, ctx: Ctx) {
  const o = await orderFor(db, actor, orderId, "manage");
  const why = reason.trim();
  if (why.length < 3) throw new BusinessError("Say why the order is cancelled.", "reason_required", "reason");
  const now = ctx.now ?? new Date();
  await db.transaction(async (tx) => {
    const cur = await locked(tx, o.id);
    if (!canOrder("cancel", cur.status as OrderStatus) || anyDispatched(await groupStatuses(tx, cur.id))) {
      throw new BusinessError(cur.status === "cancelled" ? "This order is already cancelled." : "This order has been dispatched, so it can't be cancelled. Returns come in a later phase.", "stale");
    }
    await release(tx, cur.id, now);
    await tx.update(fulfilmentGroups).set({ status: "cancelled", cancelledAt: now, updatedAt: now }).where(eq(fulfilmentGroups.orderId, cur.id));
    await tx.update(orders).set({ status: "cancelled", heldFrom: null, cancelReason: why.slice(0, 300), cancelledAt: now, updatedAt: now }).where(eq(orders.id, cur.id));
    await tx.insert(orderEvents).values({ orderId: cur.id, type: "cancelled", fromStatus: cur.status, toStatus: "cancelled", actorUserId: actor.userId, note: why.slice(0, 300) });
  });
  await audit(db, ctx, "order.cancelled", { actor: actor.userId, targetType: "order", targetId: o.id, metadata: { reason: why.slice(0, 300) } });
}

/** Pauses an order. The seller, staff, or a supplier with a parcel in it ("report a problem") may do this. */
export async function holdOrder(db: Db, actor: Actor, orderId: string, reason: string, ctx: Ctx) {
  if (!/^[0-9a-f-]{36}$/.test(orderId)) throw new AccessDenied();
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
  const bySupplier = !!o && !mayAct(actor, o, "manage") && (await supplierOf(db, actor, orderId));
  if (!o || (!bySupplier && !mayAct(actor, o, "manage"))) throw new AccessDenied();
  const why = reason.trim();
  if (why.length < 3) throw new BusinessError("Say what the problem is.", "reason_required", "reason");
  const now = ctx.now ?? new Date();
  await db.transaction(async (tx) => {
    const cur = await locked(tx, o.id);
    if (!canOrder("hold", cur.status as OrderStatus)) throw new BusinessError(cur.status === "on_hold" ? "This order is already on hold." : "This order can't be put on hold now.", "stale");
    await tx.update(orders).set({ status: "on_hold", heldFrom: cur.status, holdReason: why.slice(0, 300), updatedAt: now }).where(eq(orders.id, cur.id));
    await tx.insert(orderEvents).values({ orderId: cur.id, type: "held", fromStatus: cur.status, toStatus: "on_hold", actorUserId: actor.userId, note: why.slice(0, 300), metadata: { bySupplier } });
  });
  await audit(db, ctx, "order.held", { actor: actor.userId, targetType: "order", targetId: o.id, metadata: { bySupplier } });
  if (bySupplier && o.shopId) await notifyShop(db, o.shopId, `Problem with order ${o.reference}`, `The supplier put order ${o.reference} on hold: ${why.slice(0, 300)}\nOpen it in the Reseller hub to resume or cancel it.`, "order_held_seller");
}

export async function resumeOrder(db: Db, actor: Actor, orderId: string, ctx: Ctx) {
  const o = await orderFor(db, actor, orderId, "manage");
  const now = ctx.now ?? new Date();
  await db.transaction(async (tx) => {
    const cur = await locked(tx, o.id);
    if (cur.status !== "on_hold" || !cur.heldFrom) throw new BusinessError("This order isn't on hold.", "stale");
    const back = ["pending_confirmation", "out_of_stock"].includes(cur.heldFrom) ? (cur.heldFrom as OrderStatus) : aggregate(await groupStatuses(tx, cur.id));
    await tx.update(orders).set({ status: back, heldFrom: null, holdReason: null, updatedAt: now }).where(eq(orders.id, cur.id));
    await tx.insert(orderEvents).values({ orderId: cur.id, type: "resumed", fromStatus: "on_hold", toStatus: back, actorUserId: actor.userId });
  });
  await audit(db, ctx, "order.resumed", { actor: actor.userId, targetType: "order", targetId: o.id });
}

// ---------------------------------------------------------------- supplier steps

const STAMP: Record<GroupAction, "pickingAt" | "packedAt" | "readyAt" | "dispatchedAt"> = { start_picking: "pickingAt", pack: "packedAt", ready: "readyAt", dispatch: "dispatchedAt" };

/**
 * Moves one parcel one step: start picking → packed → ready for dispatch → dispatched. Dispatch means "handed to the
 * courier": it needs a courier booking (see logistics/service bookShipment), marks that shipment dispatched and takes
 * the stock off, all in the same transaction.
 */
export async function advanceGroup(db: Db, actor: Actor, groupId: string, action: GroupAction, ctx: Ctx) {
  if (!/^[0-9a-f-]{36}$/.test(groupId) || !GROUP_STEP[action]) throw new AccessDenied();
  const [g] = await db.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.id, groupId));
  if (!g) throw new AccessDenied();
  // Parcels from Smarttime's warehouse are packed by Smarttime staff; the others by their supplier.
  if (g.source === "smarttime") { if (!staffCan(actor.grants, "orders.support")) throw new AccessDenied(); }
  else needOrg(actor, g.organizationId, "supplier.orders.fulfil");
  const step = GROUP_STEP[action];
  const now = ctx.now ?? new Date();
  const ref = await db.transaction(async (tx) => {
    const o = await locked(tx, g.orderId);
    if (o.status === "on_hold") throw new BusinessError(`This order is on hold: ${o.holdReason ?? "ask the reseller"}.`, "on_hold");
    if (o.status === "cancelled") throw new BusinessError("This order was cancelled. Put the items back on the shelf.", "cancelled");
    const [moved] = await tx.update(fulfilmentGroups).set({ status: step.to, [STAMP[action]]: now, updatedAt: now })
      .where(and(eq(fulfilmentGroups.id, g.id), eq(fulfilmentGroups.status, step.from))).returning();
    if (!moved) throw new BusinessError("This parcel has already moved on. Refresh the page.", "stale");
    let sent: { courier: string; tracking: string } | null = null;
    if (action === "dispatch") {
      const [sh] = await tx.select({ s: shipments, courier: courierProviders.name }).from(shipments).innerJoin(courierProviders, eq(courierProviders.id, shipments.providerId))
        .where(and(eq(shipments.groupId, g.id), eq(shipments.status, "booked"))).for("update");
      if (!sh) throw new BusinessError("Book a courier for this parcel first, and put the waybill on it.", "no_booking");
      await tx.update(shipments).set({ status: "dispatched", dispatchedAt: now, lastEventAt: now, updatedAt: now }).where(eq(shipments.id, sh.s.id));
      await tx.insert(courierEvents).values({ shipmentId: sh.s.id, status: "dispatched", occurredAt: now, source: "system", dedupeKey: "dispatched", applied: true, actorUserId: actor.userId });
      await consume(tx, g.id, o.reference, actor.userId, now);
      sent = { courier: sh.courier, tracking: sh.s.trackingNumber };
    }
    await tx.insert(orderEvents).values({ orderId: o.id, groupId: g.id, type: `parcel_${step.to}`, fromStatus: step.from, toStatus: step.to, actorUserId: actor.userId, metadata: { parcel: g.number, ...(sent ?? {}) } });
    await syncOrder(tx, o, actor.userId, now);
    return { ref: o.reference, shopId: o.shopId, sent };
  });
  await audit(db, ctx, `fulfilment.${action}`, { actor: actor.userId, targetType: "fulfilment_group", targetId: g.id, metadata: { reference: ref.ref } });
  if (ref.sent && ref.shopId) {
    await notifyShop(db, ref.shopId, `Order ${ref.ref} is on its way`, `Parcel ${g.number} of order ${ref.ref} was handed to ${ref.sent.courier}, waybill ${ref.sent.tracking}.
The customer's order page shows the tracking.`, "order_dispatched_seller");
  }
}

// ---------------------------------------------------------------- notifications (dev outbox until an email provider is configured)

export async function notifyShop(db: Db, shopId: string, subject: string, body: string, template: string) {
  const [s] = await db.select({ email: users.email }).from(shops).innerJoin(users, eq(users.id, shops.ownerUserId)).where(eq(shops.id, shopId));
  if (s) await queueEmail(db, { to: s.email, subject, body, template });
}

async function notifySuppliers(db: Db, orderId: string) {
  const rows = await db.select({ email: users.email, ref: orders.reference, n: fulfilmentGroups.number }).from(fulfilmentGroups)
    .innerJoin(orders, eq(orders.id, fulfilmentGroups.orderId))
    .innerJoin(userRoles, and(eq(userRoles.organizationId, fulfilmentGroups.organizationId), eq(userRoles.role, "supplier_owner")))
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(fulfilmentGroups.orderId, orderId), eq(fulfilmentGroups.status, "stock_reserved"), eq(fulfilmentGroups.source, "supplier")));
  for (const r of rows) {
    await queueEmail(db, { to: r.email, subject: `New order to pack: ${r.ref}`, body: `Order ${r.ref} (parcel ${r.n}) is confirmed and its stock is reserved.\nOpen the supplier portal: Orders, to pick and pack it.`, template: "order_new_supplier" });
  }
}

// ---------------------------------------------------------------- reading

export type OrderTab = "confirm" | "active" | "dispatched" | "problems" | "delivered" | "cancelled" | "all";
const TAB_STATUSES: Record<Exclude<OrderTab, "all">, OrderStatus[]> = {
  confirm: ["pending_confirmation", "out_of_stock"],
  active: ["stock_reserved", "processing", "packed", "ready_for_dispatch", "on_hold"],
  dispatched: ["dispatched", "in_transit", "out_for_delivery"],
  problems: ["delivery_failed", "returning"],
  delivered: ["delivered", "completed"],
  cancelled: ["cancelled"],
};

function orderSearch(q: string | undefined): SQL | undefined {
  const s = q?.trim().slice(0, 60);
  if (!s) return undefined;
  const like = `%${s.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
  return or(ilike(orders.reference, like), ilike(orders.customerName, like), ilike(orders.customerPhone, `%${s.replace(/\D/g, "") || s}%`));
}

async function listOrders(db: Db, where: SQL[], tab: OrderTab, limit: number) {
  if (tab !== "all") where.push(inArray(orders.status, TAB_STATUSES[tab]));
  const rows = await db.select({ o: orders, f: orderFinancials, shopName: shops.name, shopHandle: shops.handle }).from(orders)
    .innerJoin(orderFinancials, eq(orderFinancials.orderId, orders.id)).leftJoin(shops, eq(shops.id, orders.shopId))
    .where(and(...where)).orderBy(desc(orders.placedAt)).limit(limit);
  const items = rows.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.productName, qty: orderItems.qty })
    .from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.o.id))).orderBy(asc(orderItems.createdAt)) : [];
  return rows.map((r) => ({ ...r, items: items.filter((i) => i.orderId === r.o.id) }));
}

async function tabCounts(db: Db, where: SQL[]) {
  const rows = await db.select({ status: orders.status, n: sql<number>`count(*)::int` }).from(orders).where(and(...where)).groupBy(orders.status);
  const sum = (ss: OrderStatus[]) => rows.filter((r) => ss.includes(r.status as OrderStatus)).reduce((s, r) => s + r.n, 0);
  return {
    confirm: sum(TAB_STATUSES.confirm), active: sum(TAB_STATUSES.active), dispatched: sum(TAB_STATUSES.dispatched), problems: sum(TAB_STATUSES.problems),
    delivered: sum(TAB_STATUSES.delivered), cancelled: sum(TAB_STATUSES.cancelled), all: rows.reduce((s, r) => s + r.n, 0),
  };
}

export async function sellerOrders(db: Db, actor: Actor, shopId: string, f: { tab?: OrderTab; q?: string } = {}) {
  if (!canAccessShop(actor.grants, shopId, "seller.orders.manage")) throw new AccessDenied();
  const base = [eq(orders.shopId, shopId)];
  const s = orderSearch(f.q);
  const [list, counts] = await Promise.all([listOrders(db, s ? [...base, s] : [...base], f.tab ?? "all", 200), tabCounts(db, base)]);
  return { list, counts };
}

export async function adminOrders(db: Db, actor: Actor, f: { tab?: OrderTab; q?: string; channel?: string } = {}) {
  need(actor, "orders.read_all");
  const base: SQL[] = [];
  if (f.channel === "marketplace") base.push(sql`${orders.shopId} IS NULL`);
  if (f.channel === "sellers") base.push(sql`${orders.shopId} IS NOT NULL`);
  const s = orderSearch(f.q);
  const [list, counts] = await Promise.all([listOrders(db, s ? [...base, s] : [...base], f.tab ?? "all", 300), tabCounts(db, base)]);
  return { list, counts };
}

async function loadOrder(db: Db, o: Order) {
  const [items, groups, f, events, shop, reservations, shipped] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(asc(orderItems.createdAt)),
    db.select({ g: fulfilmentGroups, supplier: organizations.name }).from(fulfilmentGroups).innerJoin(organizations, eq(organizations.id, fulfilmentGroups.organizationId))
      .where(eq(fulfilmentGroups.orderId, o.id)).orderBy(asc(fulfilmentGroups.number)),
    db.select().from(orderFinancials).where(eq(orderFinancials.orderId, o.id)).then((r) => r[0]),
    db.select({ e: orderEvents, actor: users.fullName }).from(orderEvents).leftJoin(users, eq(users.id, orderEvents.actorUserId)).where(eq(orderEvents.orderId, o.id)).orderBy(asc(orderEvents.id)),
    o.shopId ? db.select().from(shops).where(eq(shops.id, o.shopId)).then((r) => r[0] ?? null) : Promise.resolve(null),
    db.select({ r: stockReservations, warehouse: warehouses.code }).from(stockReservations).innerJoin(orderItems, eq(orderItems.id, stockReservations.orderItemId))
      .innerJoin(warehouses, eq(warehouses.id, stockReservations.warehouseId)).where(eq(orderItems.orderId, o.id)),
    orderShipments(db, o.id),
  ]);
  return { order: o, items, groups, financials: f, events, shop, reservations, shipments: shipped };
}
export type OrderDetail = Awaited<ReturnType<typeof loadOrder>>;

/** The seller's view: their price, Smart Price and earnings; never the supplier price or Smarttime's margin. */
export async function sellerOrder(db: Db, actor: Actor, orderId: string) {
  const o = await orderFor(db, actor, orderId, "read");
  if (!o.shopId || !canAccessShop(actor.grants, o.shopId, "seller.orders.manage")) throw new AccessDenied();
  const d = await loadOrder(db, o);
  return {
    order: d.order, shop: d.shop, groups: d.groups.map((x) => ({ number: x.g.number, status: x.g.status, dispatchedAt: x.g.dispatchedAt, dueBy: x.g.dueBy, shipment: d.shipments.find((s) => s.groupId === x.g.id) ?? null })),
    events: d.events,
    items: d.items.map((i) => ({ id: i.id, name: i.productName, option: i.optionLabel, sku: i.sku, qty: i.qty, unitPriceCents: i.unitPriceCents, unitSmartCents: i.unitSmartCents })),
    money: {
      salesCents: d.financials.salesCents, smartCents: d.financials.supplierCostCents + d.financials.platformMarginCents,
      deliveryCostCents: d.financials.deliveryCostCents, deliveryChargeCents: d.financials.deliveryChargeCents,
      grossCents: d.financials.sellerGrossCents, estimatedCents: d.financials.sellerEstimatedCents,
    },
  };
}

/** Everything, including supplier prices and Smarttime's margin: Smarttime staff only. */
export async function adminOrder(db: Db, actor: Actor, orderId: string) {
  if (!staffCan(actor.grants, "orders.read_all")) throw new AccessDenied();
  return loadOrder(db, await orderFor(db, actor, orderId, "read"));
}

export type QueueTab = "to_pick" | "picking" | "packed" | "ready" | "dispatched";
const QUEUE: Record<QueueTab, GroupStatus[]> = {
  to_pick: ["stock_reserved"], picking: ["processing"], packed: ["packed"], ready: ["ready_for_dispatch"],
  dispatched: ["dispatched", "in_transit", "out_for_delivery", "delivered", "delivery_failed", "returning"],
};

/** A supplier's picking, packing and dispatch queues. Only their own parcels; no seller prices or earnings. */
export async function supplierQueue(db: Db, actor: Actor, organizationId: string, tab: QueueTab = "to_pick") {
  needOrg(actor, organizationId, "supplier.orders.fulfil");
  return queue(db, and(eq(fulfilmentGroups.organizationId, organizationId), eq(fulfilmentGroups.source, "supplier"))!, tab);
}

/** Smarttime's own packing queue: parcels approved to ship from Smarttime's warehouse. Staff only. */
export async function smarttimeQueue(db: Db, actor: Actor, tab: QueueTab = "to_pick") {
  if (!staffCan(actor.grants, "orders.support")) throw new AccessDenied();
  return queue(db, and(eq(fulfilmentGroups.source, "smarttime"), sql`${fulfilmentGroups.status} <> 'pending'`)!, tab);
}

async function queue(db: Db, scope: SQL, tab: QueueTab) {
  const counts = await db.select({ status: fulfilmentGroups.status, n: sql<number>`count(*)::int` }).from(fulfilmentGroups)
    .where(scope).groupBy(fulfilmentGroups.status);
  const groups = await db.select({ g: fulfilmentGroups, ref: orders.reference, orderStatus: orders.status, holdReason: orders.holdReason, placedAt: orders.placedAt, city: orders.city, district: orders.district })
    .from(fulfilmentGroups).innerJoin(orders, eq(orders.id, fulfilmentGroups.orderId))
    .where(and(scope, inArray(fulfilmentGroups.status, QUEUE[tab])))
    .orderBy(tab === "dispatched" ? desc(fulfilmentGroups.dispatchedAt) : asc(sql`coalesce(${fulfilmentGroups.dueBy}, ${fulfilmentGroups.reservedAt})`))
    .limit(tab === "dispatched" ? 50 : 300);
  const ids = groups.map((x) => x.g.id);
  const [items, res, booked] = ids.length ? await Promise.all([
    db.select({ id: orderItems.id, groupId: orderItems.groupId, name: orderItems.productName, option: orderItems.optionLabel, sku: orderItems.sku, qty: orderItems.qty })
      .from(orderItems).where(inArray(orderItems.groupId, ids)).orderBy(asc(orderItems.sku)),
    db.select({ itemId: stockReservations.orderItemId, qty: stockReservations.qty, warehouse: warehouses.code }).from(stockReservations)
      .innerJoin(orderItems, eq(orderItems.id, stockReservations.orderItemId)).innerJoin(warehouses, eq(warehouses.id, stockReservations.warehouseId))
      .where(inArray(orderItems.groupId, ids)),
    db.select({ groupId: shipments.groupId, status: shipments.status, tracking: shipments.trackingNumber, courier: courierProviders.name }).from(shipments)
      .innerJoin(courierProviders, eq(courierProviders.id, shipments.providerId)).where(and(inArray(shipments.groupId, ids), sql`${shipments.status} <> 'cancelled'`)),
  ]) : [[], [], []];
  const n = (t: QueueTab) => counts.filter((c) => QUEUE[t].includes(c.status as GroupStatus)).reduce((a, c) => a + c.n, 0);
  return {
    counts: { to_pick: n("to_pick"), picking: n("picking"), packed: n("packed"), ready: n("ready"), dispatched: n("dispatched") },
    groups: groups.map((x) => ({ ...x, shipment: booked.find((b) => b.groupId === x.g.id) ?? null, items: items.filter((i) => i.groupId === x.g.id).map((i) => ({ ...i, from: res.filter((r) => r.itemId === i.id) })) })),
  };
}

/** One parcel for its supplier: what to pack and where to send it (the packing slip). */
export async function supplierGroup(db: Db, actor: Actor, groupId: string) {
  if (!/^[0-9a-f-]{36}$/.test(groupId)) throw new AccessDenied();
  const [g] = await db.select().from(fulfilmentGroups).where(eq(fulfilmentGroups.id, groupId));
  const allowed = g && (g.source === "smarttime" ? staffCan(actor.grants, "orders.support") : canAccessOrg(actor.grants, g.organizationId, "supplier.orders.fulfil"));
  if (!g || !allowed) throw new AccessDenied();
  const [o] = await db.select().from(orders).where(eq(orders.id, g.orderId));
  const [items, res, events, org, shop] = await Promise.all([
    db.select({ id: orderItems.id, name: orderItems.productName, option: orderItems.optionLabel, sku: orderItems.sku, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.groupId, g.id)).orderBy(asc(orderItems.sku)),
    db.select({ itemId: stockReservations.orderItemId, qty: stockReservations.qty, status: stockReservations.status, warehouse: warehouses.code, warehouseName: warehouses.name }).from(stockReservations)
      .innerJoin(orderItems, eq(orderItems.id, stockReservations.orderItemId)).innerJoin(warehouses, eq(warehouses.id, stockReservations.warehouseId)).where(eq(orderItems.groupId, g.id)),
    db.select({ e: orderEvents, actor: users.fullName }).from(orderEvents).leftJoin(users, eq(users.id, orderEvents.actorUserId))
      .where(and(eq(orderEvents.orderId, o.id), or(eq(orderEvents.groupId, g.id), inArray(orderEvents.type, ["placed", "confirmed", "held", "resumed", "cancelled"])))).orderBy(asc(orderEvents.id)),
    db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, g.organizationId)).then((r) => r[0]),
    o.shopId ? db.select({ name: shops.name, phone: shops.contactPhone }).from(shops).where(eq(shops.id, o.shopId)).then((r) => r[0] ?? null) : Promise.resolve(null),
  ]);
  const parcels = await db.select({ n: sql<number>`count(*)::int` }).from(fulfilmentGroups).where(eq(fulfilmentGroups.orderId, o.id));
  const shipment = (await orderShipments(db, o.id)).find((s) => s.groupId === g.id) ?? null;
  return {
    group: g, supplier: org.name, parcels: parcels[0].n, events, shipment,
    order: {
      id: o.id, reference: o.reference, status: o.status as OrderStatus, holdReason: o.holdReason, placedAt: o.placedAt, paymentMethod: o.paymentMethod,
      customerName: o.customerName, customerPhone: o.customerPhone, customerPhone2: o.customerPhone2, address: o.address, city: o.city, district: o.district,
      postalCode: o.postalCode, deliveryInstructions: o.deliveryInstructions, seller: shop?.name ?? "Smarttime",
    },
    items: items.map((i) => ({ ...i, from: res.filter((r) => r.itemId === i.id) })),
  };
}

/** The customer's view through their order-page key: what they ordered, the price they pay and where it is. No costs. */
export async function customerOrders(db: Db, key: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(key)) return [];
  const os = await db.select({ o: orders, shopName: shops.name, shopHandle: shops.handle, shopPhone: shops.contactPhone, shopWhatsapp: shops.whatsapp, shopEmail: shops.contactEmail })
    .from(orders).leftJoin(shops, eq(shops.id, orders.shopId)).where(eq(orders.accessTokenHash, sha256(key))).orderBy(asc(orders.placedAt)).limit(10);
  if (!os.length) return [];
  const items = await db.select({ orderId: orderItems.orderId, name: orderItems.productName, option: orderItems.optionLabel, qty: orderItems.qty, unitPriceCents: orderItems.unitPriceCents })
    .from(orderItems).where(inArray(orderItems.orderId, os.map((x) => x.o.id))).orderBy(asc(orderItems.createdAt));
  const shipped = await Promise.all(os.map((x) => orderShipments(db, x.o.id)));
  return os.map(({ o, ...shop }, n) => ({
    reference: o.reference, status: o.status as OrderStatus, placedAt: o.placedAt, totalCents: o.totalCents, itemsCents: o.itemsCents, deliveryChargeCents: o.deliveryChargeCents,
    paymentMethod: o.paymentMethod, customerName: o.customerName, city: o.city, district: o.district, phoneEnd: o.customerPhone.slice(-3),
    seller: shop.shopName ? { name: shop.shopName, handle: shop.shopHandle!, phone: shop.shopPhone, whatsapp: shop.shopWhatsapp, email: shop.shopEmail } : null,
    items: items.filter((i) => i.orderId === o.id).map(({ orderId: _, ...i }) => i),
    // Courier, waybill and the courier's own updates; never who booked it, notes from staff, or the recipient's name.
    shipments: shipped[n].map((s) => {
      const last = [...s.events].reverse().find((e) => e.applied && e.status !== "booked");
      return {
        courier: s.courier, trackingNumber: s.status === "booked" ? null : s.trackingNumber, link: s.status === "booked" ? null : trackingLink(s.trackingUrl, s.trackingNumber),
        status: s.status, deliveredAt: s.deliveredAt, last: last ? { status: last.status, at: last.occurredAt, location: last.location } : null,
      };
    }),
  }));
}

/** Variants a seller can put on a manual order: their shop's sellable listings with prices, Smart Price and stock. */
export async function manualOrderOptions(db: Db, actor: Actor, shopId: string) {
  if (!canAccessShop(actor.grants, shopId, "seller.orders.manage")) throw new AccessDenied();
  const entries = await shopCatalogue(db, shopId);
  return entries.flatMap((e) => e.product.variants.map((v) => ({
    variantId: v.id, label: `${e.listing.title || e.product.name}${v.optionLabel ? ` · ${v.optionLabel}` : ""}`, sku: v.sku,
    priceCents: e.prices.get(v.id)!, smartCents: v.smartCents!, lowestCents: lowestSellingPrice(v.smartCents!, v.minPriceCents), stock: v.stock,
    organizationId: e.product.organizationId,
  })));
}
