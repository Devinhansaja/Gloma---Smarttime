import "server-only";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../db/client";
import { shops } from "../db/schema";
import type { Auth } from "./session";

/** The shops this signed-in seller may manage (from shop-scoped seller grants). */
export async function sellerShops(auth: Auth) {
  const ids = auth.grants.filter((g) => g.role === "seller" && g.shopId).map((g) => g.shopId!);
  if (!ids.length) return [];
  const db = await getDb();
  return db.select({ id: shops.id, name: shops.name, handle: shops.handle, status: shops.status }).from(shops).where(ids.length === 1 ? eq(shops.id, ids[0]) : inArray(shops.id, ids));
}
