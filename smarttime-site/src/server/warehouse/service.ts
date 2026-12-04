/**
 * Smarttime's own warehouse: stock Smarttime holds itself (bought in from suppliers) and ships to customers.
 * One warehouse row with no organisation (code SMARTTIME). Staff record goods coming in, and corrections; orders
 * approved "from Smarttime's warehouse" reserve and dispatch from it like any warehouse (see orders/service).
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../db/open";
import { inventoryBalances, productVariants, warehouses } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, need, type Actor } from "../auth/actor";
import { applyMovement } from "../inventory/service";
import { loadSellable } from "../marketplace/service";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export const SMARTTIME_WAREHOUSE = "SMARTTIME";

/** The Smarttime warehouse row, created the first time it is needed. */
export async function smarttimeWarehouse(db: Db | Tx) {
  const find = () => db.select().from(warehouses).where(and(isNull(warehouses.organizationId), eq(warehouses.code, SMARTTIME_WAREHOUSE))).then((r) => r[0]);
  const found = await find();
  if (found) return found;
  await db.insert(warehouses).values({ organizationId: null, code: SMARTTIME_WAREHOUSE, name: "Smarttime warehouse", district: "Colombo" }).onConflictDoNothing();
  return (await find())!;
}

/** On hand / reserved in Smarttime's warehouse per variant (variants with none are left out). */
export async function smarttimeStock(db: Db | Tx, variantIds: string[]) {
  const out = new Map<string, { onHand: number; reserved: number }>();
  if (!variantIds.length) return out;
  const rows = await db.select({ variantId: inventoryBalances.variantId, onHand: inventoryBalances.onHand, reserved: inventoryBalances.reserved })
    .from(inventoryBalances).innerJoin(warehouses, eq(warehouses.id, inventoryBalances.warehouseId))
    .where(and(isNull(warehouses.organizationId), eq(warehouses.code, SMARTTIME_WAREHOUSE), inArray(inventoryBalances.variantId, variantIds)));
  for (const r of rows) out.set(r.variantId, { onHand: r.onHand, reserved: r.reserved });
  return out;
}

/** Goods in (positive) or a correction (negative, with a note) in Smarttime's warehouse. Returns the new on-hand count. */
export async function adjustSmarttimeStock(db: Db, actor: Actor, input: { variantId: string; delta: number; note?: string | null }, ctx: Ctx) {
  need(actor, "orders.support");
  const [v] = await db.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.id, input.variantId));
  if (!v) throw new BusinessError("Product not found.", "not_found");
  if (input.delta < 0 && !input.note?.trim()) throw new BusinessError("Say why stock is being taken off (e.g. damaged, counted wrong).", "note_required", "note");
  const w = await smarttimeWarehouse(db);
  const onHand = await db.transaction((tx) => applyMovement(tx, {
    variantId: v.id, warehouseId: w.id, delta: input.delta, reason: input.delta > 0 ? "receipt" : "correction",
    note: input.note?.trim() || (input.delta > 0 ? "Received into Smarttime warehouse" : null), actorUserId: actor.userId,
  }));
  await audit(db, ctx, "stock.smarttime_adjusted", { actor: actor.userId, targetType: "variant", targetId: v.id, metadata: { delta: input.delta } });
  return onHand;
}

export type StockFilter = "all" | "in" | "low" | "out" | "smarttime";
export const LOW_STOCK = 5;

/**
 * Admin > Catalogue: every product on sale as a card, like resellers see it, with what the supplier charges Smarttime
 * (supplier price), what Smarttime charges resellers (company price), the retail price, and stock at the supplier and
 * in Smarttime's warehouse. Filters: supplier, stock level, search.
 */
export async function adminCatalogue(db: Db, actor: Actor, f: { supplierId?: string; stock?: StockFilter; q?: string } = {}) {
  need(actor, "products.review");
  const all = await loadSellable(db, { search: f.q });
  const suppliers = [...new Map(all.map((p) => [p.organizationId, p.supplierName])).entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  const wh = await smarttimeStock(db, all.flatMap((p) => p.variants.map((v) => v.id)));
  let items = all.map((p) => {
    const variants = p.variants.map((v) => {
      const s = wh.get(v.id);
      const smarttimeFree = s ? s.onHand - s.reserved : 0;
      return { ...v, smarttimeOnHand: s?.onHand ?? 0, smarttimeFree, supplierFree: Math.max(0, v.stock - smarttimeFree) };
    });
    const supplierStock = variants.reduce((n, v) => n + v.supplierFree, 0);
    const smarttimeStockN = variants.reduce((n, v) => n + v.smarttimeFree, 0);
    return { ...p, variants, supplierStock, smarttimeStock: smarttimeStockN, totalStock: supplierStock + smarttimeStockN };
  });
  if (f.supplierId) items = items.filter((p) => p.organizationId === f.supplierId);
  if (f.stock === "in") items = items.filter((p) => p.totalStock > 0);
  if (f.stock === "low") items = items.filter((p) => p.totalStock > 0 && p.totalStock <= LOW_STOCK);
  if (f.stock === "out") items = items.filter((p) => p.totalStock <= 0);
  if (f.stock === "smarttime") items = items.filter((p) => p.variants.some((v) => v.smarttimeOnHand > 0));
  return { items, suppliers };
}
