/**
 * Bulk product import from CSV. All-or-nothing: every row is checked first, and nothing is saved
 * unless the whole file is valid. Rows with the same product_name become variants of one product.
 * Imported products start as drafts (they still need photos and a review).
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/open";
import { categories, priceHistory, products, productVariants, warehouses } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, needOrg, type Actor } from "../auth/actor";
import { csvRecords } from "../lib/csv";
import { parseLkr } from "../lib/money";
import { applyMovement } from "../inventory/service";
import { productSlug } from "./service";

export const IMPORT_COLUMNS = ["product_name", "category", "description", "brand", "sku", "option", "cost_price", "recommended_price", "min_price", "weight_grams", "warehouse_code", "opening_stock"] as const;
export const REQUIRED_COLUMNS = ["product_name", "sku", "cost_price"] as const;
export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export type ImportError = { row: number; message: string };
export type ImportResult = { ok: true; products: number; variants: number; stockRows: number } | { ok: false; errors: ImportError[] };

type Row = { line: number; name: string; category: string; description: string; brand: string; sku: string; option: string; cost: number; recommended: number | null; minPrice: number | null; weight: number | null; warehouse: string; stock: number };

export async function importProductsCsv(db: Db, actor: Actor, organizationId: string, text: string, ctx: Ctx): Promise<ImportResult> {
  needOrg(actor, organizationId, "supplier.products.manage");
  if (Buffer.byteLength(text) > MAX_IMPORT_BYTES) throw new BusinessError("The file is larger than 2 MB. Split it into smaller files.", "too_large");
  let parsed: ReturnType<typeof csvRecords>;
  try { parsed = csvRecords(text); } catch (e) { return { ok: false, errors: [{ row: 0, message: (e as Error).message }] }; }
  const missing = REQUIRED_COLUMNS.filter((c) => !parsed.header.includes(c));
  if (missing.length) return { ok: false, errors: [{ row: 1, message: `Missing column(s): ${missing.join(", ")}. Download the template for the exact headings.` }] };
  if (parsed.records.length === 0) return { ok: false, errors: [{ row: 2, message: "The file has no product rows." }] };
  if (parsed.records.length > MAX_IMPORT_ROWS) return { ok: false, errors: [{ row: 0, message: `Up to ${MAX_IMPORT_ROWS} rows per file.` }] };

  const errors: ImportError[] = [];
  const rows: Row[] = [];
  const seenSku = new Map<string, number>();
  parsed.records.forEach((r, i) => {
    const line = i + 2; // header is line 1
    const err = (message: string) => errors.push({ row: line, message });
    const name = r.product_name ?? "", sku = r.sku ?? "";
    if (name.length < 3 || name.length > 160) err("product_name must be 3–160 characters.");
    if (!SKU.test(sku)) err(`SKU "${sku}" is not valid (letters, numbers, dot, dash, underscore; up to 64).`);
    else if (seenSku.has(sku.toUpperCase())) err(`SKU "${sku}" is repeated (also on row ${seenSku.get(sku.toUpperCase())}).`);
    else seenSku.set(sku.toUpperCase(), line);
    const cost = parseLkr(r.cost_price);
    if (cost === null || cost <= 0) err(`cost_price "${r.cost_price ?? ""}" is not a valid amount (e.g. 1250 or 1250.50).`);
    const optional = (col: "recommended_price" | "min_price") => {
      if (!r[col]) return null;
      const c = parseLkr(r[col]);
      if (!c) { err(`${col} "${r[col]}" is not a valid amount; leave it empty if not needed.`); return null; }
      if (cost && c < cost) err(`${col} is below cost_price.`);
      return c;
    };
    const recommended = optional("recommended_price"), minPrice = optional("min_price");
    if (recommended && minPrice && minPrice > recommended) err("min_price is above recommended_price.");
    let weight: number | null = null;
    if (r.weight_grams) { weight = Number(r.weight_grams); if (!Number.isInteger(weight) || weight <= 0) err("weight_grams must be a whole number above zero."); }
    let stock = 0;
    if (r.opening_stock) { stock = Number(r.opening_stock); if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) err("opening_stock must be a whole number from 0."); }
    if (stock > 0 && !r.warehouse_code) err("opening_stock needs a warehouse_code.");
    rows.push({ line, name, category: (r.category ?? "").toLowerCase(), description: r.description ?? "", brand: r.brand ?? "", sku, option: r.option ?? "", cost: cost ?? 0, recommended, minPrice, weight, warehouse: (r.warehouse_code ?? "").toUpperCase(), stock });
  });

  // Look-ups against the database: categories, warehouses, SKUs already in use.
  const catSlugs = [...new Set(rows.map((r) => r.category).filter(Boolean))];
  const cats = catSlugs.length ? await db.select({ id: categories.id, slug: categories.slug }).from(categories).where(and(inArray(categories.slug, catSlugs), eq(categories.active, true))) : [];
  const catId = new Map(cats.map((c) => [c.slug, c.id]));
  const whCodes = [...new Set(rows.map((r) => r.warehouse).filter(Boolean))];
  const whs = whCodes.length ? await db.select({ id: warehouses.id, code: warehouses.code }).from(warehouses).where(and(eq(warehouses.organizationId, organizationId), inArray(warehouses.code, whCodes), eq(warehouses.active, true))) : [];
  const whId = new Map(whs.map((w) => [w.code, w.id]));
  const existing = await db.select({ sku: productVariants.sku }).from(productVariants).where(eq(productVariants.organizationId, organizationId));
  const taken = new Set(existing.map((e) => e.sku.toUpperCase()));
  for (const r of rows) {
    if (r.category && !catId.has(r.category)) errors.push({ row: r.line, message: `Category "${r.category}" does not exist. Use a category web address from the list.` });
    if (r.warehouse && !whId.has(r.warehouse)) errors.push({ row: r.line, message: `Warehouse "${r.warehouse}" is not one of your active warehouses.` });
    if (taken.has(r.sku.toUpperCase())) errors.push({ row: r.line, message: `SKU "${r.sku}" is already used by one of your products.` });
  }

  // Group into products; product-level fields must agree within a group.
  const groups = new Map<string, Row[]>();
  for (const r of rows) { const k = r.name.trim().toLowerCase(); groups.set(k, [...(groups.get(k) ?? []), r]); }
  for (const g of groups.values()) {
    const first = g[0];
    for (const r of g.slice(1)) {
      for (const [field, a, b] of [["category", first.category, r.category], ["description", first.description, r.description], ["brand", first.brand, r.brand]] as const) {
        if (b && a !== b) errors.push({ row: r.line, message: `${field} differs from row ${first.line} for the same product. Leave it empty or make it the same.` });
      }
    }
  }
  if (errors.length) return { ok: false, errors: errors.sort((a, b) => a.row - b.row).slice(0, 200) };

  let variants = 0, stockRows = 0;
  await db.transaction(async (tx) => {
    for (const g of groups.values()) {
      const first = g[0];
      const newId = randomUUID();
      const [p] = await tx.insert(products).values({
        id: newId, slug: productSlug(first.name, newId), organizationId, name: first.name.trim(), description: g.find((r) => r.description)?.description ?? "", brand: g.find((r) => r.brand)?.brand || null,
        categoryId: catId.get(g.find((r) => r.category)?.category ?? "") ?? null, createdBy: actor.userId,
      }).returning({ id: products.id });
      for (const r of g) {
        const [v] = await tx.insert(productVariants).values({ productId: p.id, organizationId, sku: r.sku, optionLabel: r.option, costCents: r.cost, recommendedCents: r.recommended, minPriceCents: r.minPrice, weightGrams: r.weight }).returning({ id: productVariants.id });
        await tx.insert(priceHistory).values({ variantId: v.id, newCents: r.cost, changedBy: actor.userId, reason: "import" });
        variants++;
        if (r.stock > 0) { await applyMovement(tx, { variantId: v.id, warehouseId: whId.get(r.warehouse)!, delta: r.stock, reason: "import", note: null, actorUserId: actor.userId }); stockRows++; }
      }
    }
  });
  await audit(db, ctx, "product.imported", { actor: actor.userId, targetType: "organization", targetId: organizationId, metadata: { products: groups.size, variants, stockRows } });
  return { ok: true, products: groups.size, variants, stockRows };
}

export const IMPORT_TEMPLATE = [
  IMPORT_COLUMNS.join(","),
  'Steel Water Bottle 750 ml,kitchen,"Double-wall steel bottle, keeps drinks cold for 12 hours.",Example Brand,BOTTLE-750-BLK,Black,1450.00,2490.00,1990.00,420,MAIN,25',
  "Steel Water Bottle 750 ml,,,,BOTTLE-750-WHT,White,1450.00,2490.00,,420,MAIN,10",
].join("\r\n") + "\r\n";
