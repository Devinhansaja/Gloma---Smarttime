/**
 * Warehouses and stock. Every change to on-hand stock is one atomic UPDATE guarded by
 * `on_hand + delta >= reserved` plus an append-only stock_movements row in the same transaction,
 * so concurrent adjustments can never take stock below zero or below what is reserved for orders.
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { inventoryBalances, productVariants, products, stockMovements, warehouses } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, needOrg, type Actor } from "../auth/actor";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type MovementReason = "opening" | "receipt" | "adjustment" | "damage" | "correction" | "import";

export async function listWarehouses(db: Db, actor: Actor, organizationId: string) {
  needOrg(actor, organizationId, "supplier.access");
  return db.select().from(warehouses).where(eq(warehouses.organizationId, organizationId)).orderBy(asc(warehouses.code));
}

export async function saveWarehouse(db: Db, actor: Actor, organizationId: string, input: { id?: string; code: string; name: string; district?: string | null; address?: string | null; active?: boolean }, ctx: Ctx) {
  needOrg(actor, organizationId, "supplier.inventory.manage");
  const values = { code: input.code.trim().toUpperCase(), name: input.name.trim(), district: input.district || null, address: input.address?.trim() || null, active: input.active ?? true, updatedAt: ctx.now ?? new Date() };
  try {
    const [row] = input.id
      ? await db.update(warehouses).set(values).where(and(eq(warehouses.id, input.id), eq(warehouses.organizationId, organizationId))).returning()
      : await db.insert(warehouses).values({ ...values, organizationId }).returning();
    if (!row) throw new BusinessError("Warehouse not found.", "not_found");
    await audit(db, ctx, input.id ? "warehouse.updated" : "warehouse.created", { actor: actor.userId, targetType: "warehouse", targetId: row.id });
    return row;
  } catch (e) {
    if (e instanceof BusinessError) throw e;
    const c = (e as { cause?: { code?: string } }).cause;
    if (c?.code === "23505") throw new BusinessError("You already have a warehouse with that code.", "code_taken", "code");
    if (c?.code === "23514") throw new BusinessError("Codes use capital letters, numbers and hyphens (up to 16).", "invalid", "code");
    throw e;
  }
}

/** Applies one stock change inside an existing transaction. Returns the new on-hand quantity. */
export async function applyMovement(tx: Tx, m: { variantId: string; warehouseId: string; delta: number; reason: MovementReason; note?: string | null; actorUserId: string }) {
  if (!Number.isInteger(m.delta) || m.delta === 0) throw new BusinessError("Enter a whole number other than zero.", "invalid", "delta");
  if (Math.abs(m.delta) > 1_000_000) throw new BusinessError("That change is too large for one adjustment.", "invalid", "delta");
  await tx.insert(inventoryBalances).values({ variantId: m.variantId, warehouseId: m.warehouseId }).onConflictDoNothing();
  const [row] = await tx.update(inventoryBalances)
    .set({ onHand: sql`${inventoryBalances.onHand} + ${m.delta}`, updatedAt: new Date() })
    .where(and(eq(inventoryBalances.variantId, m.variantId), eq(inventoryBalances.warehouseId, m.warehouseId), sql`${inventoryBalances.onHand} + ${m.delta} >= ${inventoryBalances.reserved}`))
    .returning({ onHand: inventoryBalances.onHand });
  if (!row) throw new BusinessError("Not enough stock: this would take the quantity below zero or below what is reserved for orders.", "insufficient_stock", "delta");
  await tx.insert(stockMovements).values({ ...m, note: m.note?.trim() || null, balanceAfter: row.onHand });
  return row.onHand;
}

/** Checks that the variant and warehouse both belong to an organisation the actor manages stock for. */
async function scope(db: Db | Tx, actor: Actor, variantId: string, warehouseId: string) {
  const [v] = await db.select({ org: productVariants.organizationId }).from(productVariants).where(eq(productVariants.id, variantId));
  const [w] = await db.select({ org: warehouses.organizationId, active: warehouses.active }).from(warehouses).where(eq(warehouses.id, warehouseId));
  if (!v || !w) throw new BusinessError("Product variant or warehouse not found.", "not_found");
  if (v.org !== w.org) throw new BusinessError("That warehouse belongs to a different supplier.", "invalid");
  needOrg(actor, v.org, "supplier.inventory.manage");
  if (!w.active) throw new BusinessError("That warehouse is inactive.", "inactive");
  return v.org;
}

export async function adjustStock(db: Db, actor: Actor, input: { variantId: string; warehouseId: string; delta: number; reason: Exclude<MovementReason, "import">; note?: string | null }, ctx: Ctx) {
  const org = await scope(db, actor, input.variantId, input.warehouseId);
  if (["adjustment", "damage", "correction"].includes(input.reason) && !input.note?.trim()) throw new BusinessError("Add a note explaining the change.", "note_required", "note");
  const onHand = await db.transaction((tx) => applyMovement(tx, { ...input, actorUserId: actor.userId }));
  await audit(db, ctx, "stock.adjusted", { actor: actor.userId, targetType: "variant", targetId: input.variantId, metadata: { warehouseId: input.warehouseId, delta: input.delta, reason: input.reason, organizationId: org } });
  return onHand;
}

/** Stock per variant and warehouse for one organisation, including variants with no stock yet. */
export async function inventoryFor(db: Db, actor: Actor, organizationId: string) {
  needOrg(actor, organizationId, "supplier.access");
  return db.select({
    variantId: productVariants.id, sku: productVariants.sku, optionLabel: productVariants.optionLabel, productId: products.id, productName: products.name,
    warehouseId: inventoryBalances.warehouseId, onHand: inventoryBalances.onHand, reserved: inventoryBalances.reserved,
  }).from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    // Only the supplier's own warehouses: stock Smarttime holds in its warehouse is not theirs to see or change.
    .leftJoin(inventoryBalances, and(eq(inventoryBalances.variantId, productVariants.id), sql`${inventoryBalances.warehouseId} in (select id from warehouses where organization_id = ${organizationId})`))
    .where(and(eq(productVariants.organizationId, organizationId), eq(productVariants.active, true), sql`${products.status} <> 'archived'`))
    .orderBy(asc(products.name), asc(productVariants.sku));
}

export async function movementsFor(db: Db, actor: Actor, organizationId: string, limit = 50) {
  needOrg(actor, organizationId, "supplier.access");
  return db.select({ m: stockMovements, sku: productVariants.sku, warehouse: warehouses.code }).from(stockMovements)
    .innerJoin(productVariants, eq(productVariants.id, stockMovements.variantId))
    .innerJoin(warehouses, eq(warehouses.id, stockMovements.warehouseId))
    .where(and(eq(productVariants.organizationId, organizationId), eq(warehouses.organizationId, organizationId))).orderBy(desc(stockMovements.id)).limit(limit);
}
