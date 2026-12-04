/**
 * DEVELOPMENT TEST DATA ONLY. Creates three test accounts on the development database.
 *   npm run db:seed          (stop `npm run dev` first: PGlite allows one process at a time)
 * Refuses to run when NODE_ENV=production or against a non-PGlite database unless ALLOW_DEV_SEED=1.
 *
 * Test accounts (all marked as test data, .test domain which can never receive real email):
 *   Super Admin     admin@dev.smarttime.test     password: Dev-admin-2026!     (sets up an authenticator app on first sign-in)
 *   Seller          seller@dev.smarttime.test    password: Dev-seller-2026!    (shop /s/test-shop, approved)
 *   Supplier owner  supplier@dev.smarttime.test  password: Dev-supplier-2026!  (organisation "Test Supplier (Pvt) Ltd", approved)
 *
 * Also creates (all test data): the 11 categories, warehouse MAIN, the sample catalogue (19 products with their
 * Pexels photos, see docs/ASSET_LICENSES.md) as approved products of the test supplier, a global pricing rule and
 * eight of those products in the test seller's shop, delivery figures (Rs 350 per parcel, no charge to the customer) and two
 * test couriers (a sandbox courier and a manual one; no real courier company).
 * The pricing rule (LKR 200 per unit) is the worked example from the project brief, NOT a real Smarttime margin;
 * real margins must be set by Smarttime in /admin/pricing.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import {
  categories, courierProviders, listingPrices, organizations, platformSettings, pricingRules, productImages, products, productVariants, sellerProfiles, shopListings, shops, userRoles, users, warehouses,
} from "../src/server/db/schema";
import { processProductImage, storage } from "../src/server/lib/files";
import { applyMovement } from "../src/server/inventory/service";
import { PRODUCTS, SELLER } from "../src/store/data";
import { hashPassword } from "../src/server/lib/crypto";
import { TERMS_VERSION } from "../src/server/auth/service";

async function main() {
  const url = process.env.DATABASE_URL ?? "pglite:.data/dev-db";
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed test accounts in production.");
  if (!url.startsWith("pglite:") && process.env.ALLOW_DEV_SEED !== "1") throw new Error("Refusing to seed a PostgreSQL server. Set ALLOW_DEV_SEED=1 for a disposable development database.");

  const { db, close } = await openDatabase(url, { migrate: true });
  const now = new Date();

  async function user(email: string, fullName: string, password: string) {
    const [found] = await db.select().from(users).where(eq(users.email, email));
    if (found) return found.id;
    const [u] = await db.insert(users).values({ email, fullName, phone: "0700000000", passwordHash: await hashPassword(password), status: "active", emailVerifiedAt: now }).returning({ id: users.id });
    return u.id;
  }

  const adminId = await user("admin@dev.smarttime.test", "Test Admin", "Dev-admin-2026!");
  await db.insert(userRoles).values({ userId: adminId, role: "super_admin" }).onConflictDoNothing();

  const sellerId = await user("seller@dev.smarttime.test", "Test Seller", "Dev-seller-2026!");
  await db.insert(sellerProfiles).values({ userId: sellerId, district: "Kandy", termsAcceptedAt: now, termsVersion: TERMS_VERSION }).onConflictDoNothing();
  let [shop] = await db.select().from(shops).where(eq(shops.handle, "test-shop"));
  if (!shop) [shop] = await db.insert(shops).values({ ownerUserId: sellerId, name: "Test Shop (sample)", handle: "test-shop", status: "approved" }).returning();
  await db.insert(userRoles).values({ userId: sellerId, role: "seller", shopId: shop.id }).onConflictDoNothing();

  const supplierId = await user("supplier@dev.smarttime.test", "Test Supplier", "Dev-supplier-2026!");
  let [org] = await db.select().from(organizations).where(eq(organizations.name, "Test Supplier (Pvt) Ltd"));
  if (!org) [org] = await db.insert(organizations).values({ name: "Test Supplier (Pvt) Ltd", district: "Colombo", status: "approved", reviewedBy: adminId, reviewedAt: now }).returning();
  await db.insert(userRoles).values({ userId: supplierId, role: "supplier_owner", organizationId: org.id }).onConflictDoNothing();

  // Categories (the storefront's existing eleven) and a warehouse for the test supplier.
  const CATS: [string, string][] = [["mobile", "Mobile accessories"], ["watches", "Smart watches"], ["electronics", "Electronics"], ["automotive", "Automotive"], ["security", "Security cameras"], ["kitchen", "Kitchen appliances"], ["home", "Home appliances"], ["fashion", "Fashion"], ["beauty", "Health & beauty"], ["kids", "Kids & toys"], ["tools", "Tools & hardware"]];
  await db.insert(categories).values(CATS.map(([slug, name], i) => ({ slug, name, sortOrder: i }))).onConflictDoNothing();
  await db.insert(warehouses).values({ organizationId: org.id, code: "MAIN", name: "Main store (test)", district: "Colombo" }).onConflictDoNothing();

  // Pricing: one global test rule, unless a global rule already exists.
  const TEST_MARGIN = 200_00;
  const [rule] = await db.select().from(pricingRules).where(and(eq(pricingRules.scope, "global"), isNull(pricingRules.endedAt)));
  if (!rule) await db.insert(pricingRules).values({ scope: "global", feeType: "fixed", fixedCents: TEST_MARGIN, createdBy: adminId, note: "DEVELOPMENT TEST VALUE from the brief's worked example, not a real Smarttime margin." });

  // The sample catalogue as approved supplier products (cost = sample Smart Price − test margin, suggested retail = sample price).
  const [main] = await db.select().from(warehouses).where(and(eq(warehouses.organizationId, org.id), eq(warehouses.code, "MAIN")));
  const catRows = await db.select({ id: categories.id, slug: categories.slug }).from(categories);
  const catId = new Map(catRows.map((c) => [c.slug, c.id]));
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
        productId: p.id, organizationId: org.id, sku: `TS-${s.slug.toUpperCase()}`, costCents: s.smart * 100 - TEST_MARGIN, recommendedCents: s.price * 100,
      }).returning({ id: productVariants.id });
      await tx.insert(productImages).values({ productId: p.id, storageKey: key, contentType: photo.contentType, width: photo.width, height: photo.height, bytes: photo.data.length, tint: s.tint, alt: s.name });
      if (s.stock > 0) await applyMovement(tx, { variantId: v.id, warehouseId: main.id, delta: s.stock, reason: "opening", note: "Test data", actorUserId: supplierId });
    });
    added++;
  }

  // The test seller's shop: the sample seller's picks at the sample prices.
  for (const slug of SELLER.myProducts) {
    const [p] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug));
    if (!p) continue;
    const [l] = await db.insert(shopListings).values({ shopId: shop.id, productId: p.id }).onConflictDoNothing().returning({ id: shopListings.id });
    if (!l) continue;
    const vs = await db.select().from(productVariants).where(eq(productVariants.productId, p.id));
    await db.insert(listingPrices).values(vs.map((v) => ({ listingId: l.id, variantId: v.id, priceCents: v.recommendedCents ?? v.costCents + TEST_MARGIN })));
  }
  if (added) console.log(`Added ${added} sample products.`);

  // TEST VALUES ONLY, taken from the brief's worked example (Rs 350 courier cost per parcel, no charge to the customer).
  // The real figures are a business decision for Smarttime; set them in Admin > Pricing. Existing values are kept.
  await db.insert(platformSettings).values([
    { key: "delivery.cost_cents", value: 35000 },
    { key: "delivery.customer_charge_cents", value: 0 },
  ]).onConflictDoNothing();

  // TEST COURIERS ONLY. No real courier company is named or connected: Smarttime adds its real couriers in Admin > Couriers.
  // The sandbox courier makes up waybill numbers and simulates tracking; it is refused in production.
  await db.insert(courierProviders).values([
    { code: "sandbox", name: "Test courier (sandbox)", kind: "sandbox", note: "Development only: generated waybills, simulated tracking.", createdBy: adminId },
    { code: "manual-test", name: "Manual courier (test)", kind: "manual", trackingUrl: "https://courier.example/track?n={tracking}", note: "Test data: a courier booked by phone, updates typed in or imported from CSV.", createdBy: adminId },
  ]).onConflictDoNothing();

  await close();
  console.log("Seeded development test accounts (see scripts/seed-dev.ts for the sign-in details).");
}

main().catch((e) => { console.error(e); process.exit(1); });
