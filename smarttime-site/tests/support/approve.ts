import { and, eq } from "drizzle-orm";
import type { Db } from "@/server/db/open";
import { productVariants } from "@/server/db/schema";
import type { Ctx } from "@/server/auth/service";
import type { Actor } from "@/server/auth/actor";
import { reviewProduct } from "@/server/catalog/service";

/** The brief's worked example: Smarttime's margin of LKR 200 per unit, a test value only. */
export const TEST_MARGIN = 200_00;

/** Approves a product the way an admin does, with a company price of supplier price + margin for every active variant. */
export async function approveAt(db: Db, admin: Actor, productId: string, ctx: Ctx, margin = TEST_MARGIN) {
  const vs = await db.select().from(productVariants).where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)));
  await reviewProduct(db, admin, productId, "approve", null, ctx, vs.map((v) => ({ variantId: v.id, smartCents: v.costCents + margin })));
}
