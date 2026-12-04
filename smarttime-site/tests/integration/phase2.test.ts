import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { testDb } from "../support/db";
import { approveAt } from "../support/approve";
import type { Db } from "@/server/db/open";
import { categories, inventoryBalances, organizations, priceHistory, products, stockMovements, userRoles, users } from "@/server/db/schema";
import { grantsOf, verifyEmail, signIn, type Ctx } from "@/server/auth/service";
import { AccessDenied, type Role } from "@/server/auth/rbac";
import { BusinessError, type Actor } from "@/server/auth/actor";
import * as supplier from "@/server/supplier/service";
import * as catalog from "@/server/catalog/service";
import * as inventory from "@/server/inventory/service";
import * as admin from "@/server/admin/service";
import { importProductsCsv, IMPORT_TEMPLATE } from "@/server/catalog/import";

let db: Db, close: () => Promise<void>;
const ctx: Ctx = { ip: "10.9.0.1", userAgent: "vitest" };
const APP = "http://localhost:3100";
let adminA: Actor, supportA: Actor, ownerA: Actor, ownerB: Actor, orgA: string, orgB: string, catId: string;

async function staff(email: string, role: Role): Promise<Actor> {
  const [u] = await db.insert(users).values({ email, fullName: role, status: "active" }).returning();
  await db.insert(userRoles).values({ userId: u.id, role });
  return { userId: u.id, grants: await grantsOf(db, u.id) };
}
async function newSupplier(email: string, name: string) {
  const r = await supplier.registerSupplier(db, { fullName: "Owner " + name, email, phone: "0771234567", password: "supplier pass 1", businessName: name, district: "Colombo", address: "1 Main St", acceptTerms: true }, ctx, { appUrl: APP });
  return { actor: { userId: r.userId, grants: await grantsOf(db, r.userId) } as Actor, org: r.organizationId };
}
const doc = { kind: "business_registration" as const, storageKey: "documents/x.pdf", fileName: "br.pdf", contentType: "application/pdf", bytes: 100 };
const img = { storageKey: "products/x.webp", contentType: "image/webp", width: 800, height: 800, bytes: 1000 };
const product = (sku = "MUG-1", cost = 125000): catalog.ProductInput => ({ name: "Ceramic Mug", description: "A sturdy ceramic mug for everyday use.", categoryId: catId, variants: [{ sku, optionLabel: "White", costCents: cost }] });

beforeAll(async () => {
  ({ db, close } = await testDb());
  adminA = await staff("admin@p2.test", "platform_admin");
  supportA = await staff("support@p2.test", "support_officer");
  ({ actor: ownerA, org: orgA } = await newSupplier("a@p2.test", "Supplier A"));
  ({ actor: ownerB, org: orgB } = await newSupplier("b@p2.test", "Supplier B"));
  catId = (await catalog.saveCategory(db, adminA, { name: "Kitchen", slug: "kitchen" }, ctx)).id;
});
afterAll(async () => close());

describe("supplier verification", () => {
  it("registers an unverified owner with an organisation-scoped role", async () => {
    const [o] = await db.select().from(organizations).where(eq(organizations.id, orgA));
    expect(o.status).toBe("pending_verification");
    expect(ownerA.grants).toEqual([{ role: "supplier_owner", organizationId: orgA, shopId: null }]);
    const login = await signIn(db, "a@p2.test", "supplier pass 1", ctx);
    expect(login.ok || login.code).toBe("pending_approval"); // until Smarttime approves the business
  });

  it("needs the registration certificate before submitting", async () => {
    await expect(supplier.submitForReview(db, ownerA, orgA, ctx)).rejects.toThrow(/business registration/);
    await supplier.addDocument(db, ownerA, orgA, doc, ctx);
    await supplier.submitForReview(db, ownerA, orgA, ctx);
    await expect(supplier.addDocument(db, ownerA, orgA, doc, ctx)).rejects.toThrow(/reviewing your application/);
  });

  it("keeps suppliers out of each other's organisation", async () => {
    await expect(supplier.addDocument(db, ownerB, orgA, doc, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(supplier.getSupplier(db, ownerB, orgA)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("only reviewers decide; rejection needs a reason; decisions follow the status flow", async () => {
    await expect(supplier.reviewSupplier(db, ownerA, orgA, "approve", null, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(supplier.reviewSupplier(db, supportA, orgA, "approve", null, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(supplier.reviewSupplier(db, adminA, orgA, "reject", "  ", ctx)).rejects.toThrow(/reason/);
    await supplier.reviewSupplier(db, adminA, orgA, "reject", "Certificate is unreadable", ctx);
    await supplier.submitForReview(db, ownerA, orgA, ctx); // resubmit after rejection
    const ok = await supplier.reviewSupplier(db, adminA, orgA, "approve", null, ctx);
    expect(ok.status).toBe("approved");
    await expect(supplier.reviewSupplier(db, adminA, orgA, "approve", null, ctx)).rejects.toThrow(/state/);
  });
});

describe("products, review and price history", () => {
  let pid: string;
  it("creates drafts with an initial price history entry", async () => {
    pid = (await catalog.createProduct(db, ownerA, orgA, product(), ctx))!;
    const p = await catalog.getProduct(db, ownerA, pid);
    expect(p?.product.status).toBe("draft");
    expect(p?.history).toHaveLength(1);
    expect(p?.history[0]).toMatchObject({ oldCents: null, newCents: 125000 });
  });

  it("rejects duplicate SKUs within an organisation but allows the same SKU elsewhere", async () => {
    await expect(catalog.createProduct(db, ownerA, orgA, product("mug-1"), ctx)).rejects.toThrow(/already used/);
    await expect(catalog.createProduct(db, ownerA, orgA, { ...product(), variants: [{ sku: "X", optionLabel: "", costCents: 1 }, { sku: "x", optionLabel: "", costCents: 1 }] }, ctx)).rejects.toThrow(/own SKU/);
    expect(await catalog.createProduct(db, ownerB, orgB, product(), ctx)).toBeTruthy();
  });

  it("does not let another supplier read or edit the product", async () => {
    await expect(catalog.getProduct(db, ownerB, pid)).rejects.toBeInstanceOf(AccessDenied);
    await expect(catalog.updateProduct(db, ownerB, pid, product(), ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(catalog.createProduct(db, ownerB, orgA, product("Z-1"), ctx)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("requires a photo, then goes through review", async () => {
    await expect(catalog.submitProduct(db, ownerA, pid, ctx)).rejects.toThrow(/photo/);
    await catalog.addProductImage(db, ownerA, pid, img, ctx);
    await catalog.submitProduct(db, ownerA, pid, ctx);
    await expect(catalog.reviewProduct(db, adminA, pid, "reject", "", ctx)).rejects.toThrow(/change/);
    await approveAt(db, adminA, pid, ctx);
    expect((await catalog.getProduct(db, adminA, pid))?.product.status).toBe("approved");
  });

  it("price changes are recorded and keep the product approved", async () => {
    const cur = await catalog.getProduct(db, ownerA, pid);
    const v = cur!.variants[0];
    const r = await catalog.updateProduct(db, ownerA, pid, { ...product(), variants: [{ id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: 119900 }] }, ctx);
    expect(r?.status).toBe("approved");
    const hist = await db.select().from(priceHistory).where(eq(priceHistory.variantId, v.id)).orderBy(priceHistory.id);
    expect(hist.map((h) => [h.oldCents, h.newCents])).toEqual([[null, 125000], [125000, 119900]]);
  });

  it("content changes send an approved product back to review", async () => {
    const cur = await catalog.getProduct(db, ownerA, pid);
    const v = cur!.variants[0];
    const r = await catalog.updateProduct(db, ownerA, pid, { ...product(), name: "Ceramic Mug, Large", variants: [{ id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: v.costCents }] }, ctx);
    expect(r?.status).toBe("pending_review");
  });

  it("an unapproved supplier can make drafts but not submit them", async () => {
    const [pB] = await db.select().from(products).where(eq(products.organizationId, orgB));
    await catalog.addProductImage(db, ownerB, pB.id, img, ctx);
    await expect(catalog.submitProduct(db, ownerB, pB.id, ctx)).rejects.toThrow(/approved before/);
  });
});

describe("inventory", () => {
  let wh: string, variantId: string;
  beforeAll(async () => {
    wh = (await inventory.saveWarehouse(db, ownerA, orgA, { code: "main", name: "Main store" }, ctx)).id;
    const pid = (await catalog.createProduct(db, ownerA, orgA, product("CUP-1", 50000), ctx))!;
    variantId = (await catalog.getProduct(db, ownerA, pid))!.variants[0].id;
  });

  it("stores warehouse codes in capitals and rejects duplicates", async () => {
    await expect(inventory.saveWarehouse(db, ownerA, orgA, { code: "MAIN", name: "Again" }, ctx)).rejects.toThrow(/already have/);
  });

  it("adjusts stock with a ledger entry and never goes below zero", async () => {
    expect(await inventory.adjustStock(db, ownerA, { variantId, warehouseId: wh, delta: 10, reason: "receipt" }, ctx)).toBe(10);
    await expect(inventory.adjustStock(db, ownerA, { variantId, warehouseId: wh, delta: -11, reason: "adjustment", note: "count" }, ctx)).rejects.toThrow(/Not enough stock/);
    await expect(inventory.adjustStock(db, ownerA, { variantId, warehouseId: wh, delta: -1, reason: "damage" }, ctx)).rejects.toThrow(/note/);
    expect(await inventory.adjustStock(db, ownerA, { variantId, warehouseId: wh, delta: -3, reason: "damage", note: "broken in transit" }, ctx)).toBe(7);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.variantId, variantId));
    expect(moves.map((m) => m.balanceAfter)).toEqual([10, 7]);
    await expect(db.execute(sql`update stock_movements set delta = 1`)).rejects.toThrow();
  });

  it("never oversells under concurrent adjustments", async () => {
    const attempts = await Promise.allSettled(Array.from({ length: 10 }, () => inventory.adjustStock(db, ownerA, { variantId, warehouseId: wh, delta: -1, reason: "correction", note: "parallel" }, ctx)));
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(7);
    const [bal] = await db.select().from(inventoryBalances).where(eq(inventoryBalances.variantId, variantId));
    expect(bal.onHand).toBe(0);
  });

  it("blocks other suppliers and mixing organisations", async () => {
    await expect(inventory.adjustStock(db, ownerB, { variantId, warehouseId: wh, delta: 5, reason: "receipt" }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    const whB = (await inventory.saveWarehouse(db, ownerB, orgB, { code: "B1", name: "B" }, ctx)).id;
    await expect(inventory.adjustStock(db, ownerA, { variantId, warehouseId: whB, delta: 5, reason: "receipt" }, ctx)).rejects.toThrow(/different supplier/);
  });
});

describe("CSV import", () => {
  it("imports the template as one product with two variants and opening stock", async () => {
    await db.insert(categories).values({ name: "Spare", slug: "spare" }).onConflictDoNothing();
    const r = await importProductsCsv(db, ownerA, orgA, IMPORT_TEMPLATE, ctx);
    expect(r).toEqual({ ok: true, products: 1, variants: 2, stockRows: 2 });
  });

  it("reports every problem with row numbers and saves nothing", async () => {
    const before = await db.select({ n: sql<number>`count(*)::int` }).from(products);
    const csv = "product_name,sku,cost_price,category,warehouse_code,opening_stock\n"
      + "Good Product,GOOD-1,100,kitchen,MAIN,1\n"
      + "Bad Price,BAD-1,12.345,,,\n"
      + "Dup,GOOD-1,100,,,\n"
      + "Taken,BOTTLE-750-BLK,100,,,\n"
      + "No Cat,NC-1,100,nope,,\n"
      + "No Wh,NW-1,100,,XX,3\n";
    const r = await importProductsCsv(db, ownerA, orgA, csv, ctx);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7]);
    const after = await db.select({ n: sql<number>`count(*)::int` }).from(products);
    expect(after[0].n).toBe(before[0].n);
  });

  it("explains missing columns", async () => {
    const r = await importProductsCsv(db, ownerA, orgA, "name,price\nx,1\n", ctx);
    expect(!r.ok && r.errors[0].message).toMatch(/product_name, sku, cost_price/);
  });
});

describe("admin", () => {
  it("lists and suspends users with a reason, never themselves", async () => {
    expect((await admin.listUsers(db, supportA, "p2.test")).length).toBeGreaterThanOrEqual(4);
    await expect(admin.changeUserStatus(db, supportA, ownerB.userId, "suspended", "x", ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(admin.changeUserStatus(db, adminA, adminA.userId, "suspended", "x", ctx)).rejects.toThrow(/own account/);
    await expect(admin.changeUserStatus(db, adminA, ownerB.userId, "suspended", "", ctx)).rejects.toBeInstanceOf(BusinessError);
    await admin.changeUserStatus(db, adminA, ownerB.userId, "suspended", "Fraud check", ctx);
    const [u] = await db.select().from(users).where(eq(users.id, ownerB.userId));
    expect(u.status).toBe("suspended");
  });

  it("a platform admin can't change a super admin", async () => {
    const sup = await staff("super@p2.test", "super_admin");
    await expect(admin.resetUserMfa(db, adminA, sup.userId, ctx)).rejects.toThrow(/Super Admin/);
    await admin.resetUserMfa(db, sup, adminA.userId, ctx);
  });

  it("approves seller shops and pages through the audit log", async () => {
    const { rows, next } = await admin.auditPage(db, adminA, { limit: 5 });
    expect(rows).toHaveLength(5);
    expect(next).toBeTypeOf("number");
    const older = await admin.auditPage(db, adminA, { limit: 5, before: next! });
    expect(older.rows[0].log.id).toBeLessThan(rows[4].log.id + 1);
    expect((await admin.auditPage(db, adminA, { action: "supplier." })).rows.every((r) => r.log.action.startsWith("supplier."))).toBe(true);
  });

  it("email verification of a supplier owner works", async () => {
    const [mail] = await db.execute<{ body_text: string }>(sql`select body_text from email_outbox where to_address = 'a@p2.test' order by created_at limit 1`).then((r) => r.rows);
    const token = mail.body_text.match(/token=([\w-]+)/)![1];
    expect((await verifyEmail(db, token, ctx)).ok).toBe(true);
  });
});
