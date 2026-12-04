import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import { organizations, shops } from "../db/schema";
import { requirePermission, type Auth } from "./session";
import { actorOf } from "./guard";

/** The shops this signed-in seller may manage (from shop-scoped seller grants). */
export async function sellerShops(auth: Auth) {
  const ids = auth.grants.filter((g) => g.role === "seller" && g.shopId).map((g) => g.shopId!);
  if (!ids.length) return [];
  const db = await getDb();
  return db.select({ id: shops.id, name: shops.name, handle: shops.handle, status: shops.status }).from(shops).where(ids.length === 1 ? eq(shops.id, ids[0]) : inArray(shops.id, ids));
}

/** The supplier organisation the signed-in user works for (first organisation grant). */
export async function supplierContext() {
  const auth = await requirePermission("supplier.access", "/supplier");
  const orgId = auth.grants.find((g) => g.organizationId)?.organizationId;
  if (!orgId) throw new Error("Supplier grant without organisation");
  const db = await getDb();
  const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId));
  return { auth, actor: actorOf(auth), org, db };
}

/** The seller's shop (first shop grant) for seller hub pages. `shop` is null for a seller without a shop. */
export async function sellerContext() {
  const auth = await requirePermission("seller.access", "/seller");
  const shopId = auth.grants.find((g) => g.role === "seller" && g.shopId)?.shopId;
  const db = await getDb();
  const [shop] = shopId ? await db.select().from(shops).where(eq(shops.id, shopId)) : [];
  return { auth, actor: actorOf(auth), shop: shop ?? null, db };
}

/** Smarttime staff who handle orders (approval, Smarttime's warehouse) for admin order pages. */
export async function staffContext(next = "/admin/orders") {
  const auth = await requirePermission("orders.support", next);
  return { auth, actor: actorOf(auth), db: await getDb() };
}
