/**
 * DEVELOPMENT TEST DATA ONLY. Creates three test accounts on the development database.
 *   npm run db:seed          (stop `npm run dev` first: PGlite allows one process at a time)
 * Refuses to run when NODE_ENV=production or against a non-PGlite database unless ALLOW_DEV_SEED=1.
 *
 * Test accounts (all marked as test data, .test domain which can never receive real email):
 *   Super Admin     admin@dev.smarttime.test     password: Dev-admin-2026!     (sets up an authenticator app on first sign-in)
 *   Seller          seller@dev.smarttime.test    password: Dev-seller-2026!    (shop /s/test-shop, approved)
 *   Supplier owner  supplier@dev.smarttime.test  password: Dev-supplier-2026!  (organisation "Test Supplier (Pvt) Ltd", approved)
 */
import { eq } from "drizzle-orm";
import { openDatabase } from "../src/server/db/open";
import { categories, organizations, sellerProfiles, shops, userRoles, users, warehouses } from "../src/server/db/schema";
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

  await close();
  console.log("Seeded development test accounts (see scripts/seed-dev.ts for the sign-in details).");
}

main().catch((e) => { console.error(e); process.exit(1); });
