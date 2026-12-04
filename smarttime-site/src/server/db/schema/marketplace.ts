/**
 * Phase 3: pricing rules (Smart Price) and seller listings.
 * Money is integer cents (LKR × 100). Percentages are basis points (1% = 100).
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { organizations, shops, users } from "./identity";
import { categories, productVariants, products } from "./catalog";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const cents = (name: string) => bigint(name, { mode: "number" });

export const pricingScope = pgEnum("pricing_scope", ["global", "category", "supplier"]);
export const feeType = pgEnum("fee_type", ["fixed", "percent"]);

/**
 * Smarttime's margin on top of the supplier price. Smart Price = supplier price + margin.
 * Rules are never edited: a change ends the current rule and starts a new one, so the history stays
 * and changes apply only from then on. The most specific active rule wins: supplier, then category, then global.
 */
export const pricingRules = pgTable("pricing_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  scope: pricingScope("scope").notNull(),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "restrict" }),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "restrict" }),
  feeType: feeType("fee_type").notNull(),
  fixedCents: cents("fixed_cents"),
  percentBp: integer("percent_bp"),
  minFeeCents: cents("min_fee_cents"), // percent rules only: lower and upper limit of the margin
  maxFeeCents: cents("max_fee_cents"),
  note: text("note"),
  startsAt: ts("starts_at").notNull().defaultNow(),
  endedAt: ts("ended_at"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  endedBy: uuid("ended_by").references(() => users.id, { onDelete: "set null" }),
}, (t) => [
  // one active rule per target
  uniqueIndex("pricing_rules_active_uq")
    .on(t.scope, sql`coalesce(${t.categoryId}, ${t.organizationId}, '00000000-0000-0000-0000-000000000000'::uuid)`)
    .where(sql`${t.endedAt} IS NULL`),
  check("pricing_rules_target", sql`(${t.scope} = 'global' AND ${t.categoryId} IS NULL AND ${t.organizationId} IS NULL)
    OR (${t.scope} = 'category' AND ${t.categoryId} IS NOT NULL AND ${t.organizationId} IS NULL)
    OR (${t.scope} = 'supplier' AND ${t.organizationId} IS NOT NULL AND ${t.categoryId} IS NULL)`),
  check("pricing_rules_amount", sql`(${t.feeType} = 'fixed' AND ${t.fixedCents} >= 0 AND ${t.percentBp} IS NULL AND ${t.minFeeCents} IS NULL AND ${t.maxFeeCents} IS NULL)
    OR (${t.feeType} = 'percent' AND ${t.fixedCents} IS NULL AND ${t.percentBp} BETWEEN 0 AND 10000)`),
  check("pricing_rules_limits", sql`${t.minFeeCents} IS NULL OR ${t.maxFeeCents} IS NULL OR ${t.minFeeCents} <= ${t.maxFeeCents}`),
  check("pricing_rules_ends_after_start", sql`${t.endedAt} IS NULL OR ${t.endedAt} >= ${t.startsAt}`),
]);

/** A supplier product a seller has added to their shop. Removing keeps the row (orders will point at it). */
export const shopListings = pgTable("shop_listings", {
  id: uuid("id").primaryKey().defaultRandom(),
  shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "restrict" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  title: text("title"), // seller's own marketing title; null = product name
  description: text("description"), // seller's own marketing text; null = supplier description
  featured: boolean("featured").notNull().default(false),
  removedAt: ts("removed_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("shop_listings_shop_product_uq").on(t.shopId, t.productId),
  index("shop_listings_product_idx").on(t.productId),
]);

/** The seller's selling price for each variant of a listing. */
export const listingPrices = pgTable("listing_prices", {
  listingId: uuid("listing_id").notNull().references(() => shopListings.id, { onDelete: "cascade" }),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  priceCents: cents("price_cents").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.listingId, t.variantId] }),
  check("listing_prices_positive", sql`${t.priceCents} > 0`),
]);
