/**
 * Gives the sample products their sample "Original Price" (the struck-through price), from the `was` prices in
 * src/store/data.ts. Only touches the sample products made by seed-demo.ts / seed-dev.ts (matched by slug), only
 * variants with no original price yet, and only where the sample price is above the variant's retail price.
 *   npx tsx --env-file=.env.production.local scripts/fill-original-prices.ts   (hosted site)
 *   npx tsx scripts/fill-original-prices.ts                                    (local dev database)
 * Safe to run again. Change or clear the prices per product in Admin > Products.
 */
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import { products, productVariants } from "../src/server/db/schema";
import { PRODUCTS } from "../src/store/data";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "pglite:.data/dev-db";
  const { db, close } = await openDatabase(url, { migrate: true });
  try {
    let n = 0;
    for (const s of PRODUCTS) {
      if (!s.was) continue;
      const ids = (await db.select({ id: products.id }).from(products).where(eq(products.slug, s.slug))).map((p) => p.id);
      if (!ids.length) continue;
      const done = await db.update(productVariants).set({ originalCents: s.was * 100, updatedAt: new Date() })
        .where(and(inArray(productVariants.productId, ids), isNull(productVariants.originalCents), gt(sql`${s.was * 100}`, productVariants.recommendedCents)))
        .returning({ id: productVariants.id });
      n += done.length;
    }
    console.log(`Original prices set on ${n} sample variants.`);
  } finally {
    await close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
