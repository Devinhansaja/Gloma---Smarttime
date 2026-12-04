/**
 * Seller sourcing and shop listings, plus the read side of the public store.
 *
 * A product is sellable when it is approved, its supplier is approved, it has an active variant and a pricing
 * rule gives it a Smart Price. A seller's listing shows on their storefront only while that stays true, the shop is
 * approved, and the seller's price is still at or above the lowest allowed price (Smart Price, or the supplier's
 * minimum if higher). Supplier cost and Smart Price never leave this module for shoppers.
 */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/open";
import {
  categories, inventoryBalances, listingPrices, organizations, productImages, products, productVariants, shopListings, shops, warehouses,
} from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, type Actor } from "../auth/actor";
import { AccessDenied, canAccessShop } from "../auth/rbac";
import { checkSellingPrice, lowestSellingPrice } from "../pricing/engine";

// ---------------------------------------------------------------- loading sellable products

export type SellableVariant = {
  id: string; sku: string; optionLabel: string; costCents: number; recommendedCents: number | null; minPriceCents: number | null;
  stock: number; smartCents: number | null; originalCents: number | null;
};
export type Sellable = {
  id: string; slug: string; name: string; description: string; brand: string | null; origin: "imported" | "local" | "branded" | null;
  warranty: string | null; returnPolicy: string | null; dispatchDays: number | null;
  categoryId: string | null; categorySlug: string | null; categoryName: string | null;
  organizationId: string; supplierName: string; approvedAt: Date | null;
  images: { id: string; width: number; height: number; tint: string | null }[];
  variants: SellableVariant[];
};

const escapeLike = (s: string) => s.replace(/[%_\\]/g, (c) => "\\" + c);

async function categoryIds(db: Db, slug: string) {
  const [c] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.slug, slug), eq(categories.active, true)));
  if (!c) return [];
  const kids = await db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, c.id));
  return [c.id, ...kids.map((k) => k.id)];
}

/** Approved products of approved suppliers with their active variants, available stock, photos and Smart Prices. */
export async function loadSellable(db: Db, f: { productIds?: string[]; slug?: string; search?: string; categorySlug?: string; limit?: number } = {}): Promise<Sellable[]> {
  const conds: SQL[] = [eq(products.status, "approved"), eq(organizations.status, "approved")];
  if (f.productIds) { if (!f.productIds.length) return []; conds.push(inArray(products.id, f.productIds)); }
  if (f.slug) conds.push(eq(products.slug, f.slug));
  if (f.search?.trim()) {
    const q = `%${escapeLike(f.search.trim().slice(0, 80))}%`;
    conds.push(or(ilike(products.name, q), ilike(products.description, q), ilike(products.brand, q), ilike(categories.name, q))!);
  }
  if (f.categorySlug) {
    const ids = await categoryIds(db, f.categorySlug);
    if (!ids.length) return [];
    conds.push(inArray(products.categoryId, ids));
  }
  const rows = await db.select({ p: products, supplierName: organizations.name, categorySlug: categories.slug, categoryName: categories.name })
    .from(products)
    .innerJoin(organizations, eq(organizations.id, products.organizationId))
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(and(...conds)).orderBy(desc(products.reviewedAt), asc(products.name)).limit(f.limit ?? 500);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.p.id);
  const [vs, imgs] = await Promise.all([
    db.select().from(productVariants).where(and(inArray(productVariants.productId, ids), eq(productVariants.active, true))).orderBy(asc(productVariants.createdAt)),
    db.select({ id: productImages.id, productId: productImages.productId, width: productImages.width, height: productImages.height, tint: productImages.tint })
      .from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.sortOrder), asc(productImages.createdAt)),
  ]);
  const stock = vs.length ? await db.select({ variantId: inventoryBalances.variantId, n: sql<number>`coalesce(sum(${inventoryBalances.onHand} - ${inventoryBalances.reserved}), 0)::int` })
    .from(inventoryBalances).innerJoin(warehouses, eq(warehouses.id, inventoryBalances.warehouseId))
    .where(and(inArray(inventoryBalances.variantId, vs.map((v) => v.id)), eq(warehouses.active, true)))
    .groupBy(inventoryBalances.variantId) : [];
  const stockOf = new Map(stock.map((s) => [s.variantId, s.n]));
  return rows.flatMap(({ p, supplierName, categorySlug, categoryName }) => {
    const variants = vs.filter((v) => v.productId === p.id).map((v) => ({
      id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: v.costCents, recommendedCents: v.recommendedCents, minPriceCents: v.minPriceCents,
      stock: stockOf.get(v.id) ?? 0, smartCents: v.smartCents, originalCents: v.originalCents,
    }));
    if (!variants.length) return [];
    return [{
      id: p.id, slug: p.slug, name: p.name, description: p.description, brand: p.brand, origin: p.origin,
      warranty: p.warranty, returnPolicy: p.returnPolicy, dispatchDays: p.dispatchDays,
      categoryId: p.categoryId, categorySlug, categoryName, organizationId: p.organizationId, supplierName, approvedAt: p.reviewedAt,
      images: imgs.filter((i) => i.productId === p.id).map(({ productId: _, ...i }) => i),
      variants,
    }];
  });
}

// ---------------------------------------------------------------- seller: shop access

async function shopFor(db: Db, actor: Actor, shopId: string, perm: "seller.products.manage" | "seller.shop.manage" | "seller.access" = "seller.products.manage") {
  if (!canAccessShop(actor.grants, shopId, perm)) throw new AccessDenied();
  const [s] = await db.select().from(shops).where(eq(shops.id, shopId));
  if (!s) throw new AccessDenied();
  return s;
}

const writable = (status: string) => {
  if (status === "suspended") throw new BusinessError("Your shop is suspended, so its products can't be changed. Contact Smarttime.", "shop_suspended");
  if (status === "closed") throw new BusinessError("This shop is closed.", "shop_closed");
};

// ---------------------------------------------------------------- seller: discover

export type DiscoverSort = "new" | "profit" | "price" | "stock";
export type DiscoverItem = Sellable & {
  smartFromCents: number | null; // lowest Smart Price of its variants
  recommendedFromCents: number | null;
  originalCents: number | null; // "was" price of that variant, if Smarttime set one
  profitCents: number | null; // suggested retail − Smart Price, lowest variant (estimate)
  totalStock: number;
  inShop: boolean;
};

/** The sourcing catalogue for one shop. Products with no Smart Price are shown but can't be added. */
export async function discover(db: Db, actor: Actor, shopId: string, f: { search?: string; categorySlug?: string; sort?: DiscoverSort; inStockOnly?: boolean } = {}): Promise<DiscoverItem[]> {
  await shopFor(db, actor, shopId);
  const items = await loadSellable(db, { search: f.search, categorySlug: f.categorySlug });
  const mine = await db.select({ productId: shopListings.productId }).from(shopListings).where(and(eq(shopListings.shopId, shopId), isNull(shopListings.removedAt)));
  const inShop = new Set(mine.map((m) => m.productId));
  let out = items.map((p) => {
    const priced = p.variants.filter((v) => v.smartCents !== null);
    const cheapest = priced.reduce<SellableVariant | null>((a, v) => (!a || v.smartCents! < a.smartCents! ? v : a), null);
    const rrp = p.variants.map((v) => v.recommendedCents).filter((x): x is number => x !== null);
    const lowRetail = p.variants.find((v) => v.recommendedCents !== null && v.recommendedCents === Math.min(...rrp));
    return {
      ...p,
      smartFromCents: cheapest?.smartCents ?? null,
      recommendedFromCents: rrp.length ? Math.min(...rrp) : null,
      originalCents: lowRetail?.originalCents ?? null, // struck-through "was" price beside the lowest retail price
      profitCents: cheapest && cheapest.recommendedCents !== null ? cheapest.recommendedCents - cheapest.smartCents! : null,
      totalStock: p.variants.reduce((s, v) => s + v.stock, 0),
      inShop: inShop.has(p.id),
    };
  });
  if (f.inStockOnly) out = out.filter((p) => p.totalStock > 0);
  const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) => (a === null ? 1 : b === null ? -1 : (a - b) * dir);
  if (f.sort === "profit") out.sort((a, b) => nullsLast(a.profitCents, b.profitCents, -1));
  if (f.sort === "price") out.sort((a, b) => nullsLast(a.smartFromCents, b.smartFromCents, 1));
  if (f.sort === "stock") out.sort((a, b) => b.totalStock - a.totalStock);
  return out;
}

// ---------------------------------------------------------------- seller: listings

export type PriceInput = { variantId: string; priceCents: number };

/** Checks a full set of seller prices for a product: one per active variant, each within the allowed range. */
function checkPrices(p: Sellable, prices: PriceInput[]) {
  const given = new Map(prices.map((x) => [x.variantId, x.priceCents]));
  for (const id of given.keys()) if (!p.variants.some((v) => v.id === id)) throw new BusinessError("A price was given for an option that isn't available.", "invalid", "prices");
  for (const v of p.variants) {
    const label = v.optionLabel || p.name;
    if (v.smartCents === null) throw new BusinessError("Smarttime hasn't priced this product yet, so it can't be added.", "no_smart_price");
    const price = given.get(v.id);
    if (price === undefined) throw new BusinessError(`Set a price for ${label}.`, "invalid", "prices");
    const c = checkSellingPrice(price, v.smartCents, v.minPriceCents);
    if (!c.ok) {
      const min = (c.minimum / 100).toLocaleString("en-LK", { minimumFractionDigits: 2 });
      throw new BusinessError(
        c.reason === "below_minimum" ? `${label}: the lowest price you can set is Rs ${min}.`
          : c.reason === "above_ceiling" ? `${label}: that price is too high.` : `${label}: enter a price above zero.`,
        "price_out_of_range", "prices");
    }
  }
}

async function sellableOrFail(db: Db, productId: string) {
  const [p] = await loadSellable(db, { productIds: [productId] });
  if (!p) throw new BusinessError("This product is not available to sell right now.", "unavailable");
  return p;
}

async function writePrices(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], listingId: string, prices: PriceInput[], now: Date) {
  await tx.delete(listingPrices).where(eq(listingPrices.listingId, listingId));
  if (prices.length) await tx.insert(listingPrices).values(prices.map((x) => ({ listingId, variantId: x.variantId, priceCents: x.priceCents, updatedAt: now })));
}

/** Adds a product to a shop (or brings back one that was removed) with the seller's prices. */
export async function addListing(db: Db, actor: Actor, shopId: string, productId: string, prices: PriceInput[], ctx: Ctx) {
  const shop = await shopFor(db, actor, shopId);
  writable(shop.status);
  const p = await sellableOrFail(db, productId);
  checkPrices(p, prices);
  const now = ctx.now ?? new Date();
  const id = await db.transaction(async (tx) => {
    const [row] = await tx.insert(shopListings).values({ shopId, productId })
      .onConflictDoUpdate({ target: [shopListings.shopId, shopListings.productId], set: { removedAt: null, updatedAt: now } })
      .returning({ id: shopListings.id });
    await writePrices(tx, row.id, prices, now);
    return row.id;
  });
  await audit(db, ctx, "listing.added", { actor: actor.userId, targetType: "listing", targetId: id, metadata: { shopId, productId, prices } });
  return id;
}

async function listingFor(db: Db, actor: Actor, listingId: string) {
  const [l] = await db.select().from(shopListings).where(eq(shopListings.id, listingId));
  if (!l) throw new BusinessError("That product is not in your shop.", "not_found");
  const shop = await shopFor(db, actor, l.shopId);
  return { l, shop };
}

export async function updateListing(db: Db, actor: Actor, listingId: string, input: { prices: PriceInput[]; title?: string | null; description?: string | null; featured?: boolean }, ctx: Ctx) {
  const { l, shop } = await listingFor(db, actor, listingId);
  writable(shop.status);
  if (l.removedAt) throw new BusinessError("That product was removed from your shop. Add it again from Discover.", "removed");
  const p = await sellableOrFail(db, l.productId);
  checkPrices(p, input.prices);
  const now = ctx.now ?? new Date();
  const old = await db.select().from(listingPrices).where(eq(listingPrices.listingId, listingId));
  await db.transaction(async (tx) => {
    await tx.update(shopListings).set({
      title: input.title?.trim() || null, description: input.description?.trim() || null, featured: input.featured ?? l.featured, updatedAt: now,
    }).where(eq(shopListings.id, listingId));
    await writePrices(tx, listingId, input.prices, now);
  });
  const changes = input.prices.filter((x) => old.find((o) => o.variantId === x.variantId)?.priceCents !== x.priceCents)
    .map((x) => ({ variantId: x.variantId, from: old.find((o) => o.variantId === x.variantId)?.priceCents ?? null, to: x.priceCents }));
  await audit(db, ctx, "listing.updated", { actor: actor.userId, targetType: "listing", targetId: listingId, metadata: { priceChanges: changes } });
}

export async function setFeatured(db: Db, actor: Actor, listingId: string, featured: boolean, ctx: Ctx) {
  const { shop } = await listingFor(db, actor, listingId);
  writable(shop.status);
  await db.update(shopListings).set({ featured, updatedAt: ctx.now ?? new Date() }).where(eq(shopListings.id, listingId));
}

export async function removeListing(db: Db, actor: Actor, listingId: string, ctx: Ctx) {
  const { l } = await listingFor(db, actor, listingId);
  if (l.removedAt) return;
  await db.update(shopListings).set({ removedAt: ctx.now ?? new Date(), featured: false }).where(eq(shopListings.id, listingId));
  await audit(db, ctx, "listing.removed", { actor: actor.userId, targetType: "listing", targetId: listingId, metadata: { productId: l.productId } });
}

// ---------------------------------------------------------------- seller: my shop

export type ListingIssue = "unavailable" | "no_smart_price" | "price_below_minimum" | "missing_price" | "out_of_stock";
export type MyListing = {
  listing: typeof shopListings.$inferSelect;
  product: Sellable | null; // null: no longer sellable (unapproved, archived, supplier suspended or no active variant)
  productName: string;
  rows: { variant: SellableVariant; priceCents: number | null; lowestCents: number | null; profitCents: number | null }[];
  issues: ListingIssue[];
  visible: boolean; // shown on the storefront right now (also needs the shop to be approved)
};

function judge(product: Sellable | null, prices: Map<string, number>) {
  const issues = new Set<ListingIssue>();
  if (!product) return { rows: [], issues: ["unavailable" as ListingIssue], visible: false };
  const rows = product.variants.map((v) => {
    const priceCents = prices.get(v.id) ?? null;
    const lowestCents = v.smartCents === null ? null : lowestSellingPrice(v.smartCents, v.minPriceCents);
    if (v.smartCents === null) issues.add("no_smart_price");
    else if (priceCents === null) issues.add("missing_price");
    else if (priceCents < lowestCents!) issues.add("price_below_minimum");
    return { variant: v, priceCents, lowestCents, profitCents: priceCents !== null && v.smartCents !== null ? priceCents - v.smartCents : null };
  });
  const sellableRows = rows.filter((r) => r.priceCents !== null && r.lowestCents !== null && r.priceCents >= r.lowestCents);
  if (sellableRows.length && sellableRows.every((r) => r.variant.stock <= 0)) issues.add("out_of_stock");
  return { rows, issues: [...issues], visible: sellableRows.length > 0 };
}

export async function myListings(db: Db, actor: Actor, shopId: string): Promise<MyListing[]> {
  await shopFor(db, actor, shopId, "seller.access");
  const ls = await db.select({ l: shopListings, name: products.name }).from(shopListings).innerJoin(products, eq(products.id, shopListings.productId))
    .where(and(eq(shopListings.shopId, shopId), isNull(shopListings.removedAt))).orderBy(desc(shopListings.featured), desc(shopListings.createdAt));
  if (!ls.length) return [];
  const [items, prices] = await Promise.all([
    loadSellable(db, { productIds: ls.map((x) => x.l.productId) }),
    db.select().from(listingPrices).where(inArray(listingPrices.listingId, ls.map((x) => x.l.id))),
  ]);
  return ls.map(({ l, name }) => {
    const product = items.find((i) => i.id === l.productId) ?? null;
    const own = new Map(prices.filter((x) => x.listingId === l.id).map((x) => [x.variantId, x.priceCents]));
    return { listing: l, product, productName: name, ...judge(product, own) };
  });
}

// ---------------------------------------------------------------- public storefront

export type PublicShop = typeof shops.$inferSelect;

/** An approved shop by handle; null for unknown, pending, suspended or closed shops. */
export async function publicShop(db: Db, handle: string): Promise<PublicShop | null> {
  if (!/^[a-z0-9-]{3,40}$/.test(handle)) return null;
  const [s] = await db.select().from(shops).where(and(eq(shops.handle, handle), eq(shops.status, "approved")));
  return s ?? null;
}

export type ShopEntry = { listing: typeof shopListings.$inferSelect; product: Sellable; prices: Map<string, number> };

/** What a storefront sells: listings whose product is sellable, with only the variants priced at or above the minimum. */
export async function shopCatalogue(db: Db, shopId: string, opts: { slug?: string } = {}): Promise<ShopEntry[]> {
  const conds = [eq(shopListings.shopId, shopId), isNull(shopListings.removedAt)];
  if (opts.slug) conds.push(eq(products.slug, opts.slug));
  const ls = await db.select({ l: shopListings }).from(shopListings).innerJoin(products, eq(products.id, shopListings.productId))
    .where(and(...conds)).orderBy(desc(shopListings.featured), desc(shopListings.createdAt));
  if (!ls.length) return [];
  const [items, prices] = await Promise.all([
    loadSellable(db, { productIds: ls.map((x) => x.l.productId) }),
    db.select().from(listingPrices).where(inArray(listingPrices.listingId, ls.map((x) => x.l.id))),
  ]);
  return ls.flatMap(({ l }) => {
    const product = items.find((i) => i.id === l.productId);
    if (!product) return [];
    const own = new Map(prices.filter((x) => x.listingId === l.id).map((x) => [x.variantId, x.priceCents]));
    const variants = product.variants.filter((v) => {
      const price = own.get(v.id);
      return v.smartCents !== null && price !== undefined && price >= lowestSellingPrice(v.smartCents, v.minPriceCents);
    });
    return variants.length ? [{ listing: l, product: { ...product, variants }, prices: own }] : [];
  });
}

/**
 * Smarttime's own catalogue (/shop): sellable variants that have a suggested retail price at or above their Smart
 * Price. Products without a suggested retail price are only sold through seller shops.
 */
export async function marketplaceCatalogue(db: Db, f: { slug?: string; search?: string; categorySlug?: string; productIds?: string[] } = {}): Promise<Sellable[]> {
  const items = await loadSellable(db, f);
  return items.flatMap((p) => {
    const variants = p.variants.filter((v) => v.smartCents !== null && v.recommendedCents !== null && v.recommendedCents >= lowestSellingPrice(v.smartCents, v.minPriceCents));
    return variants.length ? [{ ...p, variants }] : [];
  });
}
