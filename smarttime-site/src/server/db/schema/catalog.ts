/**
 * Phase 2: supplier verification documents, catalogue (categories, products, variants, images, price history)
 * and inventory (warehouses, balances, stock movements).
 * Money is integer cents (LKR × 100) in bigint columns. Quantities are integers.
 */
import { sql } from "drizzle-orm";
import {
  bigint, bigserial, boolean, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./identity";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();
const cents = (name: string) => bigint(name, { mode: "number" }); // safe up to 9e15 cents

// ---------------------------------------------------------------- supplier verification

export const documentKind = pgEnum("document_kind", ["business_registration", "owner_nic", "bank_proof", "other"]);

/** Files a supplier uploads for verification. Private: served only to the organisation and reviewers. */
export const supplierDocuments = pgTable("supplier_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  kind: documentKind("kind").notNull(),
  storageKey: text("storage_key").notNull(),
  fileName: text("file_name").notNull(),
  contentType: text("content_type").notNull(),
  bytes: integer("bytes").notNull(),
  uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
}, (t) => [index("supplier_documents_org_idx").on(t.organizationId)]);

// ---------------------------------------------------------------- catalogue

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("categories_slug_uq").on(t.slug),
  check("categories_slug_format", sql`${t.slug} ~ '^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$'`),
  check("categories_not_own_parent", sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`),
]);

export const productStatus = pgEnum("product_status", ["draft", "pending_review", "approved", "rejected", "archived"]);
export const productOrigin = pgEnum("product_origin", ["imported", "local", "branded"]);

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(), // public address: /shop/[slug] and /s/[handle]/[slug]
  description: text("description").notNull().default(""),
  brand: text("brand"),
  origin: productOrigin("origin"),
  warranty: text("warranty"), // e.g. "1 year supplier warranty"
  returnPolicy: text("return_policy"),
  dispatchDays: integer("dispatch_days"), // working days from order to hand-over to the courier
  status: productStatus("status").notNull().default("draft"),
  reviewNote: text("review_note"), // reason given by the reviewer on rejection
  submittedAt: ts("submitted_at"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: ts("reviewed_at"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  index("products_org_idx").on(t.organizationId, t.status),
  index("products_status_idx").on(t.status, t.submittedAt),
  uniqueIndex("products_slug_uq").on(t.slug),
  check("products_slug_format", sql`${t.slug} ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'`),
  check("products_dispatch_days_range", sql`${t.dispatchDays} IS NULL OR ${t.dispatchDays} BETWEEN 0 AND 60`),
]);

export const productVariants = pgTable("product_variants", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "restrict" }), // denormalised for SKU uniqueness
  sku: text("sku").notNull(),
  optionLabel: text("option_label").notNull().default(""), // e.g. "Black / Large"; empty for single-variant products
  costCents: cents("cost_cents").notNull(), // supplier's price to Smarttime
  recommendedCents: cents("recommended_cents"), // suggested retail price (also the /shop price)
  minPriceCents: cents("min_price_cents"), // lowest selling price the supplier permits, if any
  smartCents: cents("smart_cents"), // Smarttime's price to resellers (company price), set by an admin when approving
  originalCents: cents("original_cents"), // "was" price shown struck through, if Smarttime sets one (above the retail price)
  weightGrams: integer("weight_grams"),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("product_variants_sku_uq").on(t.organizationId, sql`upper(${t.sku})`), // case-insensitive per supplier
  index("product_variants_product_idx").on(t.productId),
  check("product_variants_cost_positive", sql`${t.costCents} > 0`),
  check("product_variants_recommended_positive", sql`${t.recommendedCents} IS NULL OR ${t.recommendedCents} > 0`),
  check("product_variants_min_price_positive", sql`${t.minPriceCents} IS NULL OR ${t.minPriceCents} > 0`),
  check("product_variants_smart_positive", sql`${t.smartCents} IS NULL OR ${t.smartCents} > 0`),
  check("product_variants_original_positive", sql`${t.originalCents} IS NULL OR ${t.originalCents} > 0`),
  check("product_variants_weight_positive", sql`${t.weightGrams} IS NULL OR ${t.weightGrams} > 0`),
  check("product_variants_sku_format", sql`${t.sku} ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'`),
]);

export const productImages = pgTable("product_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  contentType: text("content_type").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  bytes: integer("bytes").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  alt: text("alt").notNull().default(""),
  tint: text("tint"), // dominant colour (#rrggbb), used as the card backdrop
  createdAt: created(),
}, (t) => [index("product_images_product_idx").on(t.productId, t.sortOrder)]);

/** Every change to a supplier cost price. Written in the same transaction as the change. */
export const priceHistory = pgTable("price_history", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
  oldCents: cents("old_cents"), // null for the first price
  newCents: cents("new_cents").notNull(),
  changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
  reason: text("reason"),
  createdAt: created(),
}, (t) => [index("price_history_variant_idx").on(t.variantId, t.createdAt)]);

// ---------------------------------------------------------------- inventory

export const warehouses = pgTable("warehouses", {
  id: uuid("id").primaryKey().defaultRandom(),
  // The supplier's warehouse; null for Smarttime's own warehouse (stock Smarttime holds and ships itself).
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "restrict" }),
  code: text("code").notNull(),
  name: text("name").notNull(),
  district: text("district"),
  address: text("address"),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("warehouses_org_code_uq").on(t.organizationId, t.code),
  uniqueIndex("warehouses_smarttime_code_uq").on(t.code).where(sql`${t.organizationId} IS NULL`),
  check("warehouses_code_format", sql`${t.code} ~ '^[A-Z0-9][A-Z0-9-]{0,15}$'`),
]);

/** Current stock of one variant in one warehouse. `reserved` is held for open orders (Phase 4). */
export const inventoryBalances = pgTable("inventory_balances", {
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  onHand: integer("on_hand").notNull().default(0),
  reserved: integer("reserved").notNull().default(0),
  updatedAt: updated(),
}, (t) => [
  primaryKey({ columns: [t.variantId, t.warehouseId] }),
  check("inventory_on_hand_nonneg", sql`${t.onHand} >= 0`),
  check("inventory_reserved_range", sql`${t.reserved} >= 0 AND ${t.reserved} <= ${t.onHand}`),
]);

export const movementReason = pgEnum("movement_reason", ["opening", "receipt", "adjustment", "damage", "correction", "transfer_in", "transfer_out", "import", "dispatch"]);

/** Append-only stock ledger: every change to on-hand stock. Blocked from UPDATE/DELETE by a trigger (migration 0003). */
export const stockMovements = pgTable("stock_movements", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  delta: integer("delta").notNull(),
  balanceAfter: integer("balance_after").notNull(),
  reason: movementReason("reason").notNull(),
  note: text("note"),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: created(),
}, (t) => [
  index("stock_movements_variant_idx").on(t.variantId, t.createdAt),
  check("stock_movements_nonzero", sql`${t.delta} <> 0`),
]);
