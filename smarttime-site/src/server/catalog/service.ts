/**
 * Catalogue: categories (platform), supplier products with variants, photos and price history, and product review.
 *
 * Product status: draft → (submit) → pending_review → approved | rejected.
 * Editing the content of an approved product sends it back to pending_review; a rejected one returns to draft.
 * Changing a variant's cost price does not need a new review, but is always written to price_history.
 */
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { categories, organizations, priceHistory, productImages, products, productVariants } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, need, needOrg, type Actor } from "../auth/actor";
import { hasPermission } from "../auth/rbac";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const pgCode = (e: unknown) => (e as { cause?: { code?: string; constraint?: string } }).cause ?? (e as { code?: string; constraint?: string });

// ---------------------------------------------------------------- categories

export async function listCategories(db: Db, opts: { activeOnly?: boolean } = {}) {
  const q = db.select().from(categories).$dynamic();
  if (opts.activeOnly) q.where(eq(categories.active, true));
  return q.orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function saveCategory(db: Db, actor: Actor, input: { id?: string; name: string; slug: string; parentId?: string | null; active?: boolean; sortOrder?: number }, ctx: Ctx) {
  need(actor, "categories.manage");
  const values = { name: input.name.trim(), slug: input.slug, parentId: input.parentId || null, active: input.active ?? true, sortOrder: input.sortOrder ?? 0, updatedAt: ctx.now ?? new Date() };
  try {
    const [row] = input.id
      ? await db.update(categories).set(values).where(eq(categories.id, input.id)).returning()
      : await db.insert(categories).values(values).returning();
    if (!row) throw new BusinessError("Category not found.", "not_found");
    await audit(db, ctx, input.id ? "category.updated" : "category.created", { actor: actor.userId, targetType: "category", targetId: row.id, metadata: { slug: row.slug } });
    return row;
  } catch (e) {
    const c = pgCode(e);
    if (c.code === "23505") throw new BusinessError("Another category already uses that web address.", "slug_taken", "slug");
    if (c.code === "23514") throw new BusinessError("A category can't be its own parent.", "invalid", "parentId");
    throw e;
  }
}

// ---------------------------------------------------------------- products

export type VariantInput = {
  id?: string; sku: string; optionLabel: string; costCents: number; weightGrams?: number | null; active?: boolean;
  recommendedCents?: number | null; minPriceCents?: number | null;
};
export type Origin = "imported" | "local" | "branded";
export type ProductInput = {
  name: string; description: string; brand?: string | null; categoryId?: string | null; variants: VariantInput[];
  origin?: Origin | null; warranty?: string | null; returnPolicy?: string | null; dispatchDays?: number | null;
};

/** Public address part from a product name: lower-case words joined by dashes, plus a short unique suffix. */
export function productSlug(name: string, id: string) {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `${base || "product"}-${id.replace(/-/g, "").slice(0, 8)}`;
}

const extras = (input: ProductInput) => ({
  origin: input.origin ?? null,
  warranty: input.warranty?.trim() || null,
  returnPolicy: input.returnPolicy?.trim() || null,
  dispatchDays: input.dispatchDays ?? null,
});
const variantPrices = (v: VariantInput) => ({ recommendedCents: v.recommendedCents ?? null, minPriceCents: v.minPriceCents ?? null });

async function orgOf(db: Db | Tx, productId: string) {
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  if (!p) throw new BusinessError("Product not found.", "not_found");
  return p;
}

function checkVariants(vs: VariantInput[]) {
  if (vs.length === 0) throw new BusinessError("Add at least one variant (SKU and price).", "no_variants", "variants");
  if (vs.length > 100) throw new BusinessError("A product can have up to 100 variants.", "too_many", "variants");
  const skus = vs.map((v) => v.sku.toUpperCase());
  if (new Set(skus).size !== skus.length) throw new BusinessError("Each variant needs its own SKU.", "duplicate_sku", "variants");
  for (const v of vs) {
    const name = v.sku.trim() || "a variant";
    if (v.recommendedCents != null && v.recommendedCents < v.costCents) throw new BusinessError(`The suggested retail price of ${name} is below your price.`, "invalid", "variants");
    if (v.minPriceCents != null && v.minPriceCents < v.costCents) throw new BusinessError(`The lowest allowed price of ${name} is below your price.`, "invalid", "variants");
    if (v.minPriceCents != null && v.recommendedCents != null && v.minPriceCents > v.recommendedCents) throw new BusinessError(`The lowest allowed price of ${name} is above its suggested retail price.`, "invalid", "variants");
  }
}

function skuError(e: unknown): never {
  const c = pgCode(e);
  if (c.code === "23505" && String(c.constraint ?? (e as Error).message).includes("sku")) throw new BusinessError("One of these SKUs is already used by another of your products.", "sku_taken", "variants");
  if (c.code === "23514") throw new BusinessError("Check the variants: SKU uses letters, numbers, dot, dash or underscore; price and weight must be above zero.", "invalid", "variants");
  throw e;
}

export async function createProduct(db: Db, actor: Actor, organizationId: string, input: ProductInput, ctx: Ctx) {
  needOrg(actor, organizationId, "supplier.products.manage");
  checkVariants(input.variants);
  try {
    const id = await db.transaction(async (tx) => {
      const newId = randomUUID();
      const [p] = await tx.insert(products).values({
        id: newId, slug: productSlug(input.name, newId),
        organizationId, name: input.name.trim(), description: input.description.trim(), brand: input.brand?.trim() || null,
        categoryId: input.categoryId || null, createdBy: actor.userId, ...extras(input),
      }).returning({ id: products.id });
      for (const v of input.variants) {
        const [row] = await tx.insert(productVariants).values({ productId: p.id, organizationId, sku: v.sku.trim(), optionLabel: v.optionLabel.trim(), costCents: v.costCents, weightGrams: v.weightGrams ?? null, ...variantPrices(v) }).returning({ id: productVariants.id });
        await tx.insert(priceHistory).values({ variantId: row.id, oldCents: null, newCents: v.costCents, changedBy: actor.userId, reason: "created" });
      }
      return p.id;
    });
    await audit(db, ctx, "product.created", { actor: actor.userId, targetType: "product", targetId: id, metadata: { organizationId } });
    return id;
  } catch (e) { if (e instanceof BusinessError) throw e; skuError(e); }
}

/** Saves content and variants. Removed variants are deactivated (never deleted, they may have stock and history). */
export async function updateProduct(db: Db, actor: Actor, productId: string, input: ProductInput, ctx: Ctx) {
  const current = await orgOf(db, productId);
  needOrg(actor, current.organizationId, "supplier.products.manage");
  if (current.status === "archived") throw new BusinessError("Archived products can't be edited.", "archived");
  checkVariants(input.variants.filter((v) => v.active !== false));
  const now = ctx.now ?? new Date();
  const x = extras(input);
  const contentChanged = current.name !== input.name.trim() || current.description !== input.description.trim()
    || (current.brand ?? "") !== (input.brand?.trim() ?? "") || (current.categoryId ?? null) !== (input.categoryId || null)
    || current.origin !== x.origin || current.warranty !== x.warranty || current.returnPolicy !== x.returnPolicy || current.dispatchDays !== x.dispatchDays;
  try {
    const result = await db.transaction(async (tx) => {
      const existing = await tx.select().from(productVariants).where(eq(productVariants.productId, productId));
      const byId = new Map(existing.map((v) => [v.id, v]));
      let structural = false;
      const keep = new Set<string>();
      for (const v of input.variants) {
        const old = v.id ? byId.get(v.id) : undefined;
        if (v.id && !old) throw new BusinessError("A variant does not belong to this product.", "invalid", "variants");
        if (!old) {
          structural = true;
          const [row] = await tx.insert(productVariants).values({ productId, organizationId: current.organizationId, sku: v.sku.trim(), optionLabel: v.optionLabel.trim(), costCents: v.costCents, weightGrams: v.weightGrams ?? null, active: v.active ?? true, ...variantPrices(v) }).returning({ id: productVariants.id });
          await tx.insert(priceHistory).values({ variantId: row.id, oldCents: null, newCents: v.costCents, changedBy: actor.userId, reason: "created" });
          keep.add(row.id);
          continue;
        }
        keep.add(old.id);
        if (old.sku !== v.sku.trim() || old.optionLabel !== v.optionLabel.trim() || (old.active !== (v.active ?? true))) structural = true;
        // Raising the supplier price above the company price would sell at a loss: Smarttime prices it again.
        if (old.smartCents !== null && v.costCents > old.smartCents && (v.active ?? true)) structural = true;
        // Once Smarttime has priced a variant, its retail price is Smarttime's: the supplier's suggestion no longer changes it.
        const prices = old.smartCents !== null ? { minPriceCents: v.minPriceCents ?? null } : variantPrices(v);
        await tx.update(productVariants).set({ sku: v.sku.trim(), optionLabel: v.optionLabel.trim(), costCents: v.costCents, weightGrams: v.weightGrams ?? null, active: v.active ?? true, ...prices, updatedAt: now }).where(eq(productVariants.id, old.id));
        if (old.costCents !== v.costCents) await tx.insert(priceHistory).values({ variantId: old.id, oldCents: old.costCents, newCents: v.costCents, changedBy: actor.userId, reason: "edited" });
      }
      for (const old of existing) if (!keep.has(old.id) && old.active) {
        structural = true;
        await tx.update(productVariants).set({ active: false, updatedAt: now }).where(eq(productVariants.id, old.id));
      }
      const needsReview = contentChanged || structural;
      const status = !needsReview ? current.status : current.status === "approved" ? "pending_review" : current.status === "rejected" ? "draft" : current.status;
      await tx.update(products).set({
        name: input.name.trim(), description: input.description.trim(), brand: input.brand?.trim() || null, categoryId: input.categoryId || null,
        ...x, status, updatedAt: now, ...(status === "pending_review" && current.status === "approved" ? { submittedAt: now } : {}),
      }).where(eq(products.id, productId));
      return { status, reReview: status !== current.status };
    });
    await audit(db, ctx, "product.updated", { actor: actor.userId, targetType: "product", targetId: productId, metadata: { status: result.status } });
    return result;
  } catch (e) { if (e instanceof BusinessError) throw e; skuError(e); }
}

export async function submitProduct(db: Db, actor: Actor, productId: string, ctx: Ctx) {
  const p = await orgOf(db, productId);
  needOrg(actor, p.organizationId, "supplier.products.manage");
  const [org] = await db.select({ status: organizations.status }).from(organizations).where(eq(organizations.id, p.organizationId));
  if (org.status !== "approved") throw new BusinessError("Your supplier account must be approved before products can be submitted.", "supplier_not_approved");
  const problems: string[] = [];
  if (!p.categoryId) problems.push("choose a category");
  if (p.description.trim().length < 20) problems.push("write a description of at least 20 characters");
  const [v] = await db.select({ n: sql<number>`count(*)::int` }).from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)));
  if (!v.n) problems.push("add an active variant");
  const [img] = await db.select({ n: sql<number>`count(*)::int` }).from(productImages).where(eq(productImages.productId, productId));
  if (!img.n) problems.push("add at least one photo");
  if (problems.length) throw new BusinessError(`Before submitting: ${problems.join(", ")}.`, "incomplete");
  const now = ctx.now ?? new Date();
  const [row] = await db.update(products).set({ status: "pending_review", submittedAt: now, reviewNote: null, updatedAt: now })
    .where(and(eq(products.id, productId), inArray(products.status, ["draft", "rejected"]))).returning({ id: products.id });
  if (!row) throw new BusinessError("This product is already submitted or approved.", "state");
  await audit(db, ctx, "product.submitted", { actor: actor.userId, targetType: "product", targetId: productId });
}

export type VariantPriceInput = { variantId: string; smartCents: number | null; retailCents?: number | null; originalCents?: number | null };

/** Checks admin prices against the active variants: each needs a company price at or above the supplier price. */
async function checkPrices(db: Db | Tx, productId: string, prices: VariantPriceInput[]) {
  const vs = await db.select().from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)));
  if (!vs.length) throw new BusinessError("This product has no active variant to price.", "invalid", "prices");
  const by = new Map(prices.map((x) => [x.variantId, x]));
  return vs.map((v) => {
    const name = v.optionLabel || v.sku;
    const x = by.get(v.id);
    if (!x || x.smartCents === null || !Number.isSafeInteger(x.smartCents) || x.smartCents <= 0) throw new BusinessError(`Enter the company price for ${name}.`, "price_required", "prices");
    if (x.smartCents < v.costCents) throw new BusinessError(`The company price for ${name} is below the supplier's price (${(v.costCents / 100).toLocaleString("en-LK")}).`, "below_cost", "prices");
    if (x.retailCents != null && x.retailCents < x.smartCents) throw new BusinessError(`The retail price for ${name} is below its company price.`, "invalid", "prices");
    if (x.retailCents != null && v.minPriceCents != null && x.retailCents < v.minPriceCents) throw new BusinessError(`The retail price for ${name} is below the supplier's lowest allowed price.`, "invalid", "prices");
    const retailCents = x.retailCents === undefined ? v.recommendedCents : x.retailCents;
    const originalCents = x.originalCents === undefined ? v.originalCents : x.originalCents;
    if (originalCents != null && (retailCents == null || originalCents <= retailCents)) throw new BusinessError(`The original price for ${name} must be above its retail price (it is shown struck through).`, "invalid", "prices");
    return { v, smartCents: x.smartCents, retailCents, originalCents };
  });
}

/**
 * Approve (with Smarttime's price for every active variant: what resellers pay, and the retail price on smarttime.lk)
 * or send back with a note. A product is only listed once it is approved with its prices.
 */
export async function reviewProduct(db: Db, actor: Actor, productId: string, decision: "approve" | "reject", note: string | null, ctx: Ctx, prices: VariantPriceInput[] = []) {
  need(actor, "products.review");
  const reason = note?.trim() || null;
  if (decision === "reject" && !reason) throw new BusinessError("Say what needs to change; the supplier will see it.", "reason_required", "note");
  const now = ctx.now ?? new Date();
  const set = await db.transaction(async (tx) => {
    const priced = decision === "approve" ? await checkPrices(tx, productId, prices) : [];
    const [row] = await tx.update(products).set({ status: decision === "approve" ? "approved" : "rejected", reviewNote: reason, reviewedBy: actor.userId, reviewedAt: now, updatedAt: now })
      .where(and(eq(products.id, productId), eq(products.status, "pending_review"))).returning({ id: products.id });
    if (!row) throw new BusinessError("This product is no longer waiting for review. Reload the page.", "state");
    for (const x of priced) await tx.update(productVariants).set({ smartCents: x.smartCents, recommendedCents: x.retailCents, originalCents: x.originalCents, updatedAt: now }).where(eq(productVariants.id, x.v.id));
    return priced.map((x) => ({ sku: x.v.sku, smartCents: x.smartCents, retailCents: x.retailCents, originalCents: x.originalCents }));
  });
  await audit(db, ctx, `product.${decision === "approve" ? "approved" : "rejected"}`, { actor: actor.userId, targetType: "product", targetId: productId, metadata: { note: reason, ...(set.length ? { prices: set } : {}) } });
}

/** Changes Smarttime's prices of an approved product. Takes effect at once; placed orders keep their prices. */
export async function setProductPrices(db: Db, actor: Actor, productId: string, prices: VariantPriceInput[], ctx: Ctx) {
  need(actor, "products.review");
  const now = ctx.now ?? new Date();
  const set = await db.transaction(async (tx) => {
    const [p] = await tx.select({ status: products.status }).from(products).where(eq(products.id, productId)).for("update");
    if (p?.status !== "approved") throw new BusinessError("Prices are set when the product is approved.", "state");
    const priced = await checkPrices(tx, productId, prices);
    for (const x of priced) await tx.update(productVariants).set({ smartCents: x.smartCents, recommendedCents: x.retailCents, originalCents: x.originalCents, updatedAt: now }).where(eq(productVariants.id, x.v.id));
    return priced.map((x) => ({ sku: x.v.sku, smartCents: x.smartCents, retailCents: x.retailCents, originalCents: x.originalCents }));
  });
  await audit(db, ctx, "product.prices_set", { actor: actor.userId, targetType: "product", targetId: productId, metadata: { prices: set } });
}

export async function archiveProduct(db: Db, actor: Actor, productId: string, ctx: Ctx) {
  const p = await orgOf(db, productId);
  needOrg(actor, p.organizationId, "supplier.products.manage");
  await db.update(products).set({ status: "archived", updatedAt: ctx.now ?? new Date() }).where(eq(products.id, productId));
  await audit(db, ctx, "product.archived", { actor: actor.userId, targetType: "product", targetId: productId });
}

// ---------------------------------------------------------------- images

export const MAX_IMAGES = 10;

export async function addProductImage(db: Db, actor: Actor, productId: string, img: { storageKey: string; contentType: string; width: number; height: number; bytes: number; alt?: string; tint?: string | null }, ctx: Ctx) {
  const p = await orgOf(db, productId);
  needOrg(actor, p.organizationId, "supplier.products.manage");
  const [c] = await db.select({ n: sql<number>`count(*)::int`, max: sql<number>`coalesce(max(${productImages.sortOrder}), -1)::int` }).from(productImages).where(eq(productImages.productId, productId));
  if (c.n >= MAX_IMAGES) throw new BusinessError(`A product can have up to ${MAX_IMAGES} photos.`, "too_many");
  const [row] = await db.insert(productImages).values({ productId, ...img, alt: img.alt ?? "", sortOrder: c.max + 1 }).returning();
  // New photos change what customers see: approved products go back to review.
  if (p.status === "approved") await db.update(products).set({ status: "pending_review", submittedAt: ctx.now ?? new Date() }).where(eq(products.id, productId));
  await audit(db, ctx, "product.image_added", { actor: actor.userId, targetType: "product", targetId: productId });
  return row;
}

export async function removeProductImage(db: Db, actor: Actor, imageId: string, ctx: Ctx) {
  const [img] = await db.select().from(productImages).where(eq(productImages.id, imageId));
  if (!img) throw new BusinessError("Photo not found.", "not_found");
  const p = await orgOf(db, img.productId);
  needOrg(actor, p.organizationId, "supplier.products.manage");
  await db.delete(productImages).where(eq(productImages.id, imageId));
  await audit(db, ctx, "product.image_removed", { actor: actor.userId, targetType: "product", targetId: img.productId });
  return img;
}

export async function makeCover(db: Db, actor: Actor, imageId: string) {
  const [img] = await db.select().from(productImages).where(eq(productImages.id, imageId));
  if (!img) throw new BusinessError("Photo not found.", "not_found");
  const p = await orgOf(db, img.productId);
  needOrg(actor, p.organizationId, "supplier.products.manage");
  const [m] = await db.select({ min: sql<number>`min(${productImages.sortOrder})::int` }).from(productImages).where(eq(productImages.productId, img.productId));
  await db.update(productImages).set({ sortOrder: m.min - 1 }).where(eq(productImages.id, imageId));
}

/** Who may see a product photo: anyone once approved; otherwise the supplier and product reviewers. */
export async function imageFor(db: Db, actor: Actor | null, imageId: string) {
  const [row] = await db.select({ img: productImages, status: products.status, organizationId: products.organizationId })
    .from(productImages).innerJoin(products, eq(products.id, productImages.productId)).where(eq(productImages.id, imageId));
  if (!row) return null;
  if (row.status === "approved") return { ...row.img, isPublic: true };
  if (actor && (hasPermission(actor.grants, "products.review") || actor.grants.some((g) => g.organizationId === row.organizationId))) return { ...row.img, isPublic: false };
  return null;
}

// ---------------------------------------------------------------- reads

export async function listOrgProducts(db: Db, actor: Actor, organizationId: string) {
  needOrg(actor, organizationId, "supplier.access");
  const rows = await db.select({
    p: products,
    variants: sql<number>`(select count(*)::int from ${productVariants} v where v.product_id = ${products.id} and v.active)`,
    minCost: sql<number | null>`(select min(v.cost_cents)::bigint from ${productVariants} v where v.product_id = ${products.id} and v.active)`,
    cover: sql<string | null>`(select i.id from ${productImages} i where i.product_id = ${products.id} order by i.sort_order limit 1)`,
  }).from(products).where(and(eq(products.organizationId, organizationId), ne(products.status, "archived"))).orderBy(desc(products.updatedAt));
  return rows.map((r) => ({ ...r.p, variantCount: r.variants, minCost: r.minCost === null ? null : Number(r.minCost), coverImageId: r.cover }));
}

export async function getProduct(db: Db, actor: Actor, productId: string) {
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  if (!p) return null;
  if (!hasPermission(actor.grants, "products.review")) needOrg(actor, p.organizationId, "supplier.access");
  const [variants, images, [org], history] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, productId)).orderBy(asc(productVariants.createdAt)),
    db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)),
    db.select({ id: organizations.id, name: organizations.name, status: organizations.status }).from(organizations).where(eq(organizations.id, p.organizationId)),
    db.select({ h: priceHistory, sku: productVariants.sku }).from(priceHistory).innerJoin(productVariants, eq(productVariants.id, priceHistory.variantId))
      .where(eq(productVariants.productId, productId)).orderBy(desc(priceHistory.id)).limit(50),
  ]);
  return { product: p, variants, images, org, history: history.map((r) => ({ ...r.h, sku: r.sku })) };
}

export async function reviewQueue(db: Db, actor: Actor, status: "pending_review" | "approved" | "rejected" = "pending_review") {
  need(actor, "products.review");
  return db.select({ id: products.id, name: products.name, status: products.status, submittedAt: products.submittedAt, updatedAt: products.updatedAt, supplier: organizations.name })
    .from(products).innerJoin(organizations, eq(organizations.id, products.organizationId))
    .where(eq(products.status, status)).orderBy(status === "pending_review" ? asc(products.submittedAt) : desc(products.updatedAt)).limit(200);
}
