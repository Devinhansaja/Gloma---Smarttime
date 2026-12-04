/**
 * Phase 4: orders, fulfilment groups, stock reservations and the order event history.
 * Money is integer cents (LKR × 100). Prices and costs are copied onto the order when it is placed, so later
 * changes to products, listings or pricing rules never change an existing order.
 */
import { sql } from "drizzle-orm";
import { bigint, bigserial, check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizations, shops, users } from "./identity";
import { productVariants, products, warehouses } from "./catalog";
import { pricingRules, shopListings } from "./marketplace";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const cents = (name: string) => bigint(name, { mode: "number" });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

/** The brief's full lifecycle. Phase 4 moves orders up to `dispatched`; delivery and returns follow in Phases 5 and 7. */
export const orderStatus = pgEnum("order_status", [
  "draft", "pending_confirmation", "confirmed", "stock_reserved", "processing", "packed", "ready_for_dispatch", "dispatched",
  "in_transit", "out_for_delivery", "delivered", "completed",
  "cancelled", "on_hold", "out_of_stock", "delivery_failed", "return_requested", "returning", "returned", "refunded",
]);
/** Kept apart from the fulfilment status, as the brief requires. */
export const paymentStatus = pgEnum("payment_status", [
  "pending_payment", "authorized", "paid", "failed", "refunded", "partially_refunded", "cod_awaiting_collection", "cod_collected", "cod_reconciled",
]);
/** Only cash on delivery is offered; other methods need a provider decision and credentials. */
export const paymentMethod = pgEnum("payment_method", ["cod"]);
export const salesChannel = pgEnum("sales_channel", ["marketplace", "shop", "facebook", "whatsapp", "instagram", "tiktok", "phone", "offline"]);
export const fulfilmentStatus = pgEnum("fulfilment_status", [
  "pending", "stock_reserved", "processing", "packed", "ready_for_dispatch", "dispatched", "cancelled",
  // Phase 5: the parcel follows its shipment
  "in_transit", "out_for_delivery", "delivered", "delivery_failed", "returning",
]);
/** Who ships a parcel: the supplier from their own warehouse, or Smarttime from its warehouse. Chosen when Smarttime approves the order. */
export const fulfilmentSource = pgEnum("fulfilment_source", ["supplier", "smarttime"]);
export const reservationStatus = pgEnum("reservation_status", ["active", "released", "consumed"]);

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull(), // shown to customers, e.g. ST-7K4M9Q2X
  shopId: uuid("shop_id").references(() => shops.id, { onDelete: "restrict" }), // null = Smarttime's own catalogue
  channel: salesChannel("channel").notNull(),
  status: orderStatus("status").notNull(),
  heldFrom: orderStatus("held_from"), // the status to return to when an order on hold is resumed
  paymentMethod: paymentMethod("payment_method").notNull().default("cod"),
  paymentStatus: paymentStatus("payment_status").notNull(),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  customerPhone2: text("customer_phone2"),
  address: text("address").notNull(),
  city: text("city").notNull(),
  district: text("district").notNull(),
  postalCode: text("postal_code"),
  deliveryInstructions: text("delivery_instructions"),
  sellerNote: text("seller_note"), // private to the seller and Smarttime
  itemsCents: cents("items_cents").notNull(),
  deliveryChargeCents: cents("delivery_charge_cents").notNull(),
  totalCents: cents("total_cents").notNull(),
  codAmountCents: cents("cod_amount_cents").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  accessTokenHash: text("access_token_hash").notNull(), // SHA-256 of the customer's confirmation-page key
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }), // seller for manual orders
  cancelReason: text("cancel_reason"),
  holdReason: text("hold_reason"),
  placedAt: created(),
  confirmedAt: ts("confirmed_at"),
  cancelledAt: ts("cancelled_at"),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("orders_reference_uq").on(t.reference),
  unique("orders_idempotency_uq").on(t.idempotencyKey, t.shopId).nullsNotDistinct(),
  index("orders_shop_idx").on(t.shopId, t.placedAt),
  index("orders_status_idx").on(t.status, t.placedAt),
  index("orders_token_idx").on(t.accessTokenHash),
  check("orders_reference_format", sql`${t.reference} ~ '^ST-[0-9A-Z]{8}$'`),
  check("orders_channel_shop", sql`(${t.channel} = 'marketplace') = (${t.shopId} IS NULL)`),
  check("orders_amounts", sql`${t.itemsCents} > 0 AND ${t.deliveryChargeCents} >= 0 AND ${t.totalCents} = ${t.itemsCents} + ${t.deliveryChargeCents} AND ${t.codAmountCents} BETWEEN 0 AND ${t.totalCents}`),
  check("orders_held_from", sql`(${t.status} = 'on_hold') = (${t.heldFrom} IS NOT NULL)`),
]);

/** One parcel's worth of work for one supplier. */
export const fulfilmentGroups = pgTable("fulfilment_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  number: integer("number").notNull(), // 1, 2, … within the order
  status: fulfilmentStatus("status").notNull().default("pending"),
  source: fulfilmentSource("source").notNull().default("supplier"),
  codAmountCents: cents("cod_amount_cents").notNull(), // what the courier collects for this parcel
  dueBy: ts("due_by"), // dispatch target from the products' dispatch days, when every product has one
  reservedAt: ts("reserved_at"),
  pickingAt: ts("picking_at"),
  packedAt: ts("packed_at"),
  readyAt: ts("ready_at"),
  dispatchedAt: ts("dispatched_at"),
  deliveredAt: ts("delivered_at"),
  cancelledAt: ts("cancelled_at"),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("fulfilment_groups_order_org_uq").on(t.orderId, t.organizationId),
  uniqueIndex("fulfilment_groups_order_no_uq").on(t.orderId, t.number),
  index("fulfilment_groups_queue_idx").on(t.organizationId, t.status),
  check("fulfilment_groups_cod", sql`${t.codAmountCents} >= 0`),
]);

/** A line of an order with everything needed later: what was sold, at what price, and what it cost. */
export const orderItems = pgTable("order_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
  groupId: uuid("group_id").notNull().references(() => fulfilmentGroups.id, { onDelete: "restrict" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  listingId: uuid("listing_id").references(() => shopListings.id, { onDelete: "restrict" }),
  productName: text("product_name").notNull(),
  optionLabel: text("option_label").notNull().default(""),
  sku: text("sku").notNull(),
  qty: integer("qty").notNull(),
  unitPriceCents: cents("unit_price_cents").notNull(), // what the customer pays
  unitCostCents: cents("unit_cost_cents").notNull(), // supplier price
  unitSmartCents: cents("unit_smart_cents").notNull(), // supplier price + Smarttime margin
  pricingRuleId: uuid("pricing_rule_id").references(() => pricingRules.id, { onDelete: "restrict" }),
  createdAt: created(),
}, (t) => [
  index("order_items_order_idx").on(t.orderId),
  index("order_items_variant_idx").on(t.variantId),
  check("order_items_qty", sql`${t.qty} BETWEEN 1 AND 100`),
  check("order_items_prices", sql`${t.unitCostCents} > 0 AND ${t.unitSmartCents} >= ${t.unitCostCents} AND ${t.unitPriceCents} >= ${t.unitSmartCents}`),
]);

/**
 * The money view of an order when it was placed. Seller orders: the seller keeps the price minus the Smart Price
 * and delivery cost. Smarttime's own orders: no seller share; Smarttime keeps the margin plus the retail difference.
 */
export const orderFinancials = pgTable("order_financials", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id, { onDelete: "restrict" }),
  salesCents: cents("sales_cents").notNull(),
  supplierCostCents: cents("supplier_cost_cents").notNull(),
  platformMarginCents: cents("platform_margin_cents").notNull(),
  retailMarginCents: cents("retail_margin_cents").notNull(), // Smarttime's own orders only: price − Smart Price
  deliveryCostCents: cents("delivery_cost_cents").notNull(),
  deliveryChargeCents: cents("delivery_charge_cents").notNull(),
  sellerGrossCents: cents("seller_gross_cents").notNull(),
  sellerEstimatedCents: cents("seller_estimated_cents").notNull(),
  createdAt: created(),
}, (t) => [
  check("order_financials_split", sql`${t.salesCents} = ${t.supplierCostCents} + ${t.platformMarginCents} + ${t.retailMarginCents} + ${t.sellerGrossCents}`),
]);

/** Stock held for an order line in one warehouse. Active reservations add up to inventory_balances.reserved. */
export const stockReservations = pgTable("stock_reservations", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderItemId: uuid("order_item_id").notNull().references(() => orderItems.id, { onDelete: "restrict" }),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  qty: integer("qty").notNull(),
  status: reservationStatus("status").notNull().default("active"),
  createdAt: created(),
  closedAt: ts("closed_at"),
}, (t) => [
  index("stock_reservations_item_idx").on(t.orderItemId),
  index("stock_reservations_active_idx").on(t.variantId, t.warehouseId).where(sql`${t.status} = 'active'`),
  check("stock_reservations_qty", sql`${t.qty} > 0`),
  check("stock_reservations_closed", sql`(${t.status} = 'active') = (${t.closedAt} IS NULL)`),
]);

/** Append-only history of everything that happened to an order (UPDATE / DELETE blocked by a trigger, migration 0006). */
export const orderEvents = pgTable("order_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "restrict" }),
  groupId: uuid("group_id").references(() => fulfilmentGroups.id, { onDelete: "restrict" }),
  type: text("type").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  note: text("note"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: created(),
}, (t) => [index("order_events_order_idx").on(t.orderId, t.id)]);

/** Settings Smarttime staff change in the admin portal (delivery figures). Every change is audited. */
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "restrict" }),
  updatedAt: updated(),
});

/**
 * Messages for Smarttime staff in Admin > Alerts: a reseller's sale (shop and profit), a price that differs from the
 * retail price, an order waiting for approval. Kept for the record; `readAt` marks them seen.
 */
export const adminAlertKind = pgEnum("admin_alert_kind", ["sale", "price_changed", "order_to_approve"]);
export const adminAlerts = pgTable("admin_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: adminAlertKind("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "cascade" }),
  shopId: uuid("shop_id").references(() => shops.id, { onDelete: "set null" }),
  amountCents: cents("amount_cents"), // the reseller's profit for a sale
  readAt: ts("read_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  index("admin_alerts_created_idx").on(t.createdAt),
  index("admin_alerts_unread_idx").on(t.readAt),
]);
