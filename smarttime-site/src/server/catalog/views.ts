import "server-only";
import type { Db } from "../db/open";
import { listCategories } from "./service";

/** Active categories with their parent's name, for select boxes. */
export async function categoryOptions(db: Db) {
  const cats = await listCategories(db, { activeOnly: true });
  const byId = new Map(cats.map((c) => [c.id, c.name]));
  return cats.map((c) => ({ id: c.id, name: c.name, parentName: c.parentId ? byId.get(c.parentId) ?? null : null }));
}
