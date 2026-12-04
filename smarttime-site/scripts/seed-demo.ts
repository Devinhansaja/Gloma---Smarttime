/**
 * DEMO DATA for a hosted preview (e.g. the live Vercel site), so the store has something to show.
 *   npx tsx --env-file=.env.production.local scripts/seed-demo.ts
 *
 * Unlike scripts/seed-dev.ts it creates NO account anyone can sign in to:
 * - "Demo Supplier (sample)" and "Demo Shop (sample)" belong to users with no password and an .invalid email, which can
 *   never receive mail, so neither sign-in nor a password reset can reach them. Staff manage them from Admin.
 *   To sign in as them, give them passwords with scripts/demo-passwords.ts (written to a git-ignored file only).
 * - Product photos go into the database (stored_files), like uploads with STORAGE_DRIVER=database.
 * Adds the sample catalogue (39 products with their Pexels photos, see docs/ASSET_LICENSES.md) as approved products of the
 * demo supplier, with opening stock, and eight of them in the demo shop at the sample prices.
 * Only if nothing is set yet, it also adds the brief's example figures, clearly labelled as DEMO values, so the shop can
 * sell: a global margin rule of LKR 200 per unit, and Rs 350 courier cost per parcel with no charge to the customer.
 * Real values are Smarttime's decision: change them in Admin > Pricing. Existing settings and products are never changed.
 * Safe to run again: it skips what is already there.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import {
  categories, listingPrices, organizations, platformSettings, pricingRules, productImages, products, productVariants, sellerProfiles, shopListings, shops, userRoles, users, warehouses,
} from "../src/server/db/schema";
import { processProductImage, storage, useDatabaseStorage } from "../src/server/lib/files";
import { applyMovement } from "../src/server/inventory/service";
import { PRODUCTS, SELLER } from "../src/store/data";
import { TERMS_VERSION } from "../src/server/auth/service";

const DEMO_MARGIN = 200_00;
const CATS: [string, string][] = [["mobile", "Mobile accessories"], ["watches", "Smart watches"], ["electronics", "Electronics"], ["automotive", "Automotive"], ["security", "Security cameras"], ["kitchen", "Kitchen appliances"], ["home", "Home appliances"], ["fashion", "Fashion"], ["beauty", "Health & beauty"], ["kids", "Kids & toys"], ["tools", "Tools & hardware"]];

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL (see .env.production.local).");
  const { db, close } = await openDatabase(url, { migrate: true });
  useDatabaseStorage(db);
  const now = new Date();
  try {
    // Who approved the demo records: the first Super Admin, if there is one.
    const [admin] = await db.select({ id: users.id }).from(users).innerJoin(userRoles, eq(userRoles.userId, users.id)).where(eq(userRoles.role, "super_admin")).limit(1);
    const adminId = admin?.id ?? null;

    /** A user that cannot sign in: no password, an email that can never receive mail. */
    async function noLoginUser(email: string, fullName: string) {
      const [found] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (found) return found.id;
      const [u] = await db.insert(users).values({ email, fullName, passwordHash: null, status: "active", emailVerifiedAt: now }).returning({ id: users.id });
      return u.id;
    }

    const supplierId = await noLoginUser("supplier@demo.smarttime.invalid", "Demo Supplier (no sign-in)");
    let [org] = await db.select().from(organizations).where(eq(organizations.name, "Demo Supplier (sample)"));
    if (!org) [org] = await db.insert(organizations).values({ name: "Demo Supplier (sample)", district: "Colombo", status: "approved", reviewedBy: adminId, reviewedAt: now }).returning();
    await db.insert(userRoles).values({ userId: supplierId, role: "supplier_owner", organizationId: org.id }).onConflictDoNothing();

    const sellerId = await noLoginUser("seller@demo.smarttime.invalid", "Demo Seller (no sign-in)");
    await db.insert(sellerProfiles).values({ userId: sellerId, district: "Colombo", termsAcceptedAt: now, termsVersion: TERMS_VERSION }).onConflictDoNothing();
    let [shop] = await db.select().from(shops).where(eq(shops.handle, "demo-shop"));
    if (!shop) [shop] = await db.insert(shops).values({ ownerUserId: sellerId, name: "Demo Shop (sample)", handle: "demo-shop", status: "approved" }).returning();
    await db.insert(userRoles).values({ userId: sellerId, role: "seller", shopId: shop.id }).onConflictDoNothing();

    await db.insert(categories).values(CATS.map(([slug, name], i) => ({ slug, name, sortOrder: i }))).onConflictDoNothing();
    await db.insert(warehouses).values({ organizationId: org.id, code: "MAIN", name: "Demo store (sample)", district: "Colombo" }).onConflictDoNothing();

    const [rule] = await db.select().from(pricingRules).where(and(eq(pricingRules.scope, "global"), isNull(pricingRules.endedAt)));
    if (!rule) {
      await db.insert(pricingRules).values({ scope: "global", feeType: "fixed", fixedCents: DEMO_MARGIN, createdBy: adminId, note: "DEMO VALUE from the brief's worked example, not a real Smarttime margin. Set the real one here." });
      console.log("Added a DEMO global margin rule (LKR 200 per unit). Replace it in Admin > Pricing.");
    }

    const [main] = await db.select().from(warehouses).where(and(eq(warehouses.organizationId, org.id), eq(warehouses.code, "MAIN")));
    const catId = new Map((await db.select({ id: categories.id, slug: categories.slug }).from(categories)).map((c) => [c.slug, c.id]));
    let added = 0;
    for (const s of PRODUCTS) {
      const [exists] = await db.select({ id: products.id }).from(products).where(eq(products.slug, s.slug));
      if (exists) continue;
      const photo = await processProductImage(await fs.readFile(path.join(process.cwd(), "public", "products", `${s.slug}.webp`)));
      const key = `products/${randomUUID()}.webp`;
      await storage.put(key, photo.data);
      await db.transaction(async (tx) => {
        const [p] = await tx.insert(products).values({
          slug: s.slug, organizationId: org.id, categoryId: catId.get(s.category) ?? null, name: s.name,
          description: [s.blurb, "", ...s.details].join(String.fromCharCode(10)), origin: s.origin, warranty: s.warranty ?? null, dispatchDays: 1,
          status: "approved", submittedAt: now, reviewedBy: adminId, reviewedAt: now, createdBy: supplierId,
        }).returning({ id: products.id });
        const [v] = await tx.insert(productVariants).values({
          productId: p.id, organizationId: org.id, sku: `DEMO-${s.slug.toUpperCase()}`, costCents: s.smart * 100 - DEMO_MARGIN, recommendedCents: s.price * 100,
        }).returning({ id: productVariants.id });
        await tx.insert(productImages).values({ productId: p.id, storageKey: key, contentType: photo.contentType, width: photo.width, height: photo.height, bytes: photo.data.length, tint: s.tint, alt: s.name });
        if (s.stock > 0) await applyMovement(tx, { variantId: v.id, warehouseId: main.id, delta: s.stock, reason: "opening", note: "Demo data", actorUserId: supplierId });
      });
      added++;
    }
    console.log(`Products: ${added} added, ${PRODUCTS.length - added} already there.`);

    let listed = 0;
    for (const slug of SELLER.myProducts) {
      const [p] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug));
      if (!p) continue;
      const [l] = await db.insert(shopListings).values({ shopId: shop.id, productId: p.id }).onConflictDoNothing().returning({ id: shopListings.id });
      if (!l) continue;
      const vs = await db.select().from(productVariants).where(eq(productVariants.productId, p.id));
      await db.insert(listingPrices).values(vs.map((v) => ({ listingId: l.id, variantId: v.id, priceCents: v.recommendedCents ?? v.costCents + DEMO_MARGIN })));
      listed++;
    }
    console.log(`Demo shop /s/demo-shop: ${listed} products listed.`);

    const added2 = await db.insert(platformSettings).values([
      { key: "delivery.cost_cents", value: 35000 },
      { key: "delivery.customer_charge_cents", value: 0 },
    ]).onConflictDoNothing().returning({ key: platformSettings.key });
    if (added2.length) console.log("Added DEMO delivery figures (Rs 350 courier cost per parcel, no charge to the customer). Change them in Admin > Pricing.");
  } finally {
    await close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
