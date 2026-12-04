import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { testDb } from "../support/db";
import { approveAt } from "../support/approve";
import type { Db } from "@/server/db/open";
import { auditLogs, inventoryBalances, productImages, userRoles, users, warehouses } from "@/server/db/schema";
import { grantsOf, registerSeller, type Ctx } from "@/server/auth/service";
import { AccessDenied, type Role } from "@/server/auth/rbac";
import type { Actor } from "@/server/auth/actor";
import * as supplier from "@/server/supplier/service";
import * as catalog from "@/server/catalog/service";
import * as inventory from "@/server/inventory/service";
import * as admin from "@/server/admin/service";
import * as market from "@/server/marketplace/service";
import * as shopSvc from "@/server/marketplace/shop";
import { toStoreItem } from "@/server/marketplace/views";

let db: Db, close: () => Promise<void>;
const ctx: Ctx = { ip: "10.9.0.3", userAgent: "vitest" };
const APP = "http://localhost:3100";
const LKR = (n: number) => n * 100;
let adminA: Actor, supportA: Actor, owner: Actor, org: string, kitchen: string, kettles: string;
let sellerB: Actor, shopB: string, sellerC: Actor, shopC: string;
let watch: string, watchVariant: string, mug: string;

async function staff(email: string, role: Role): Promise<Actor> {
  const [u] = await db.insert(users).values({ email, fullName: role, status: "active" }).returning();
  await db.insert(userRoles).values({ userId: u.id, role });
  return { userId: u.id, grants: await grantsOf(db, u.id) };
}
async function seller(email: string, handle: string) {
  const r = await registerSeller(db, { fullName: "Seller " + handle, email, phone: "0771234567", password: "seller pass 1", shopName: "Shop " + handle, handle, district: "Kandy", acceptTerms: true }, ctx, { autoApprove: false, appUrl: APP });
  if (!r.ok) throw new Error(r.code);
  return { actor: { userId: r.value.userId, grants: await grantsOf(db, r.value.userId) } as Actor, shop: r.value.shopId };
}
async function approvedProduct(name: string, sku: string, cost: number, opts: { categoryId?: string; recommended?: number; min?: number; stock?: number } = {}) {
  const id = (await catalog.createProduct(db, owner, org, {
    name, description: `${name} for the acceptance test, with enough words.`, categoryId: opts.categoryId ?? kettles,
    variants: [{ sku, optionLabel: "", costCents: cost, recommendedCents: opts.recommended ?? null, minPriceCents: opts.min ?? null }],
  }, ctx))!;
  await db.insert(productImages).values({ productId: id, storageKey: `products/${sku.toLowerCase()}.webp`, contentType: "image/webp", width: 800, height: 800, bytes: 1000 });
  await catalog.submitProduct(db, owner, id, ctx);
  await approveAt(db, adminA, id, ctx);
  const p = await catalog.getProduct(db, owner, id);
  if (opts.stock) {
    const [wh] = await db.select().from(warehouses).where(eq(warehouses.organizationId, org));
    await inventory.adjustStock(db, owner, { variantId: p!.variants[0].id, warehouseId: wh.id, delta: opts.stock, reason: "opening" }, ctx);
  }
  return { id, variantId: p!.variants[0].id };
}

beforeAll(async () => {
  ({ db, close } = await testDb());
  adminA = await staff("admin@p3.test", "platform_admin");
  supportA = await staff("support@p3.test", "support_officer");
  const r = await supplier.registerSupplier(db, { fullName: "Supplier A", email: "a@p3.test", phone: "0771234567", password: "supplier pass 1", businessName: "Supplier A", district: "Colombo", address: "1 Main St", acceptTerms: true }, ctx, { appUrl: APP });
  owner = { userId: r.userId, grants: await grantsOf(db, r.userId) };
  org = r.organizationId;
  await supplier.addDocument(db, owner, org, { kind: "business_registration", storageKey: "documents/x.pdf", fileName: "br.pdf", contentType: "application/pdf", bytes: 100 }, ctx);
  await supplier.submitForReview(db, owner, org, ctx);
  await supplier.reviewSupplier(db, adminA, org, "approve", null, ctx);
  kitchen = (await catalog.saveCategory(db, adminA, { name: "Kitchen", slug: "kitchen" }, ctx)).id;
  kettles = (await catalog.saveCategory(db, adminA, { name: "Kettles", slug: "kettles", parentId: kitchen }, ctx)).id;
  owner = { userId: owner.userId, grants: await grantsOf(db, owner.userId) };
  await inventory.saveWarehouse(db, owner, org, { code: "main", name: "Main" }, ctx);
  // Acceptance scenario: Smart Watch, supplier price LKR 2,000, 100 units.
  ({ id: watch, variantId: watchVariant } = await approvedProduct("Smart Watch", "SW-1", LKR(2000), { recommended: LKR(3900), stock: 100 }));
  ({ id: mug } = await approvedProduct("Plain Mug", "MUG-1", LKR(500)));
  ({ actor: sellerB, shop: shopB } = await seller("b@p3.test", "seller-b"));
  ({ actor: sellerC, shop: shopC } = await seller("c@p3.test", "seller-c"));
});
afterAll(async () => close());

describe("company prices set when approving", () => {
  it("approval needs a company price for every active variant, at or above the supplier price", async () => {
    const id = (await catalog.createProduct(db, owner, org, {
      name: "Glass Kettle", description: "Glass kettle for the acceptance test, with enough words.", categoryId: kettles,
      variants: [{ sku: "GK-1", optionLabel: "", costCents: LKR(3000), recommendedCents: LKR(5000) }],
    }, ctx))!;
    await db.insert(productImages).values({ productId: id, storageKey: "products/gk-1.webp", contentType: "image/webp", width: 800, height: 800, bytes: 1000 });
    await catalog.submitProduct(db, owner, id, ctx);
    const [v] = (await catalog.getProduct(db, owner, id))!.variants;
    await expect(catalog.reviewProduct(db, adminA, id, "approve", null, ctx)).rejects.toThrow(/company price/);
    await expect(catalog.reviewProduct(db, adminA, id, "approve", null, ctx, [{ variantId: v.id, smartCents: LKR(2999) }])).rejects.toThrow(/below the supplier/);
    await expect(catalog.reviewProduct(db, adminA, id, "approve", null, ctx, [{ variantId: v.id, smartCents: LKR(3200), retailCents: LKR(3100) }])).rejects.toThrow(/retail price/);
    for (const a of [sellerB, owner, supportA]) {
      await expect(catalog.reviewProduct(db, a, id, "approve", null, ctx, [{ variantId: v.id, smartCents: LKR(3200) }])).rejects.toBeInstanceOf(AccessDenied);
    }
    expect((await catalog.getProduct(db, owner, id))!.product.status).toBe("pending_review");
    await catalog.reviewProduct(db, adminA, id, "approve", null, ctx, [{ variantId: v.id, smartCents: LKR(3250), retailCents: LKR(4900) }]);
    const [w] = await market.loadSellable(db, { productIds: [id] });
    expect(w.variants[0]).toMatchObject({ smartCents: LKR(3250), recommendedCents: LKR(4900) });
    const [log] = await db.select().from(auditLogs).where(and(eq(auditLogs.action, "product.approved"), eq(auditLogs.targetId, id)));
    expect(log.metadata).toMatchObject({ prices: [{ sku: "GK-1", smartCents: LKR(3250), retailCents: LKR(4900) }] });
  });

  it("the brief's Smart Watch: supplier 2,000 + Smarttime 200 = company price 2,200", async () => {
    const [w] = await market.loadSellable(db, { productIds: [watch] });
    expect(w.variants[0].smartCents).toBe(LKR(2200));
  });

  it("admins change prices of approved products; others can't", async () => {
    for (const a of [sellerB, owner, supportA]) {
      await expect(catalog.setProductPrices(db, a, mug, [], ctx)).rejects.toBeInstanceOf(AccessDenied);
    }
    const [m] = await market.loadSellable(db, { productIds: [mug] });
    await catalog.setProductPrices(db, adminA, mug, [{ variantId: m.variants[0].id, smartCents: LKR(650) }], ctx);
    expect((await market.loadSellable(db, { productIds: [mug] }))[0].variants[0].smartCents).toBe(LKR(650));
    expect(await db.select().from(auditLogs).where(and(eq(auditLogs.action, "product.prices_set"), eq(auditLogs.targetId, mug)))).toHaveLength(1);
  });

  it("an optional original (struck-through) price must be above the retail price", async () => {
    const [m] = await market.loadSellable(db, { productIds: [mug] });
    const v = m.variants[0];
    const set = (retailCents: number | null, originalCents: number | null) =>
      catalog.setProductPrices(db, adminA, mug, [{ variantId: v.id, smartCents: v.smartCents, retailCents, originalCents }], ctx);
    await expect(set(null, LKR(900))).rejects.toMatchObject({ code: "invalid" }); // nothing to strike through against
    await expect(set(LKR(900), LKR(900))).rejects.toMatchObject({ code: "invalid" });
    await set(LKR(900), LKR(1200));
    expect((await market.loadSellable(db, { productIds: [mug] }))[0].variants[0].originalCents).toBe(LKR(1200));
    await set(v.recommendedCents, null);
    expect((await market.loadSellable(db, { productIds: [mug] }))[0].variants[0].originalCents).toBeNull();
  });

  it("a supplier raising their price above the company price sends the product back to review; a lower price doesn't", async () => {
    const edit = async (cost: number) => {
      const p = (await catalog.getProduct(db, owner, mug))!;
      return catalog.updateProduct(db, owner, mug, {
        name: p.product.name, description: p.product.description, categoryId: p.product.categoryId,
        variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: cost, recommendedCents: LKR(9000) })),
      }, ctx);
    };
    expect(await edit(LKR(600))).toMatchObject({ status: "approved", reReview: false });
    // The supplier's new suggested retail doesn't replace the price Smarttime set.
    expect((await market.loadSellable(db, { productIds: [mug] }))[0].variants[0].recommendedCents).toBeNull();
    expect(await edit(LKR(700))).toMatchObject({ status: "pending_review", reReview: true });
    await approveAt(db, adminA, mug, ctx);
  });
});

describe("seller sourcing and listings", () => {
  let listing: string;
  it("Discover shows Smart Price, suggested retail and estimated margin, never another shop's data", async () => {
    const [w] = (await market.discover(db, sellerB, shopB, { search: "smart watch" }));
    expect(w).toMatchObject({ id: watch, smartFromCents: LKR(2200), recommendedFromCents: LKR(3900), profitCents: LKR(1700), totalStock: 100, inShop: false });
    await expect(market.discover(db, sellerB, shopC)).rejects.toBeInstanceOf(AccessDenied);
    await expect(market.discover(db, owner, shopB)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("refuses prices below the Smart Price and missing prices", async () => {
    await expect(market.addListing(db, sellerB, shopB, watch, [{ variantId: watchVariant, priceCents: LKR(2199) }], ctx)).rejects.toThrow(/lowest price you can set is Rs 2,200/);
    await expect(market.addListing(db, sellerB, shopB, watch, [], ctx)).rejects.toThrow(/Set a price/);
    await expect(market.addListing(db, sellerB, shopB, mug, [{ variantId: watchVariant, priceCents: LKR(4000) }], ctx)).rejects.toThrow(/isn't available/);
  });

  it("Seller B adds the Smart Watch at LKR 4,000 (acceptance scenario)", async () => {
    listing = await market.addListing(db, sellerB, shopB, watch, [{ variantId: watchVariant, priceCents: LKR(4000) }], ctx);
    const mine = await market.myListings(db, sellerB, shopB);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ visible: true, issues: [] });
    expect(mine[0].rows[0]).toMatchObject({ priceCents: LKR(4000), lowestCents: LKR(2200), profitCents: LKR(1800) });
    expect((await market.discover(db, sellerB, shopB)).find((i) => i.id === watch)?.inShop).toBe(true);
  });

  it("other sellers can't touch the listing", async () => {
    await expect(market.updateListing(db, sellerC, listing, { prices: [{ variantId: watchVariant, priceCents: LKR(2500) }] }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(market.removeListing(db, sellerC, listing, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(market.myListings(db, sellerC, shopB)).rejects.toBeInstanceOf(AccessDenied);
    await expect(market.addListing(db, sellerC, shopB, mug, [], ctx)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("the supplier's lowest allowed price is enforced", async () => {
    const { id, variantId } = await approvedProduct("Kettle", "KT-1", LKR(1000), { min: LKR(1500) });
    await expect(market.addListing(db, sellerC, shopC, id, [{ variantId, priceCents: LKR(1300) }], ctx)).rejects.toThrow(/Rs 1,500/);
    await market.addListing(db, sellerC, shopC, id, [{ variantId, priceCents: LKR(1500) }], ctx);
  });

  it("updates prices, marketing text and featured, with an audit record of price changes", async () => {
    await market.updateListing(db, sellerB, listing, { prices: [{ variantId: watchVariant, priceCents: LKR(3990) }], title: "Smart Watch Pro Look", description: "Our best seller.", featured: true }, ctx);
    const [m] = await market.myListings(db, sellerB, shopB);
    expect(m.listing).toMatchObject({ title: "Smart Watch Pro Look", description: "Our best seller.", featured: true });
    const [a] = await db.select().from(auditLogs).where(eq(auditLogs.action, "listing.updated"));
    expect(a.metadata).toMatchObject({ priceChanges: [{ variantId: watchVariant, from: LKR(4000), to: LKR(3990) }] });
  });
});

describe("storefront", () => {
  it("a pending shop has no public storefront; approval publishes it", async () => {
    expect(await market.publicShop(db, "seller-b")).toBeNull();
    await admin.reviewShop(db, adminA, shopB, "approve", null, ctx);
    const shop = await market.publicShop(db, "seller-b");
    expect(shop?.id).toBe(shopB);
  });

  it("shows the seller's price and never supplier cost or Smart Price to shoppers", async () => {
    const [e] = await market.shopCatalogue(db, shopB);
    const item = toStoreItem(e.product, { priceOf: (id) => e.prices.get(id)!, href: "/s/seller-b/x", withSmart: false, title: e.listing.title });
    expect(item.price).toBe(3990);
    expect(item.name).toBe("Smart Watch Pro Look");
    const json = JSON.stringify(item);
    expect(json).not.toContain("\"smart\"");
    expect(json).not.toContain(String(LKR(2000)));
    expect(json).not.toContain("2200");
    expect(json).not.toMatch(/cost/i);
    const forSeller = toStoreItem(e.product, { priceOf: (id) => e.prices.get(id)!, href: "/x", withSmart: true });
    expect(forSeller.smart).toBe(2200);
  });

  it("a margin increase hides options priced below the new minimum until the seller updates them (prospective)", async () => {
    await market.updateListing(db, sellerB, (await market.myListings(db, sellerB, shopB))[0].listing.id, { prices: [{ variantId: watchVariant, priceCents: LKR(2300) }] }, ctx);
    await catalog.setProductPrices(db, adminA, watch, [{ variantId: watchVariant, smartCents: LKR(2400) }], ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(0);
    const [m] = await market.myListings(db, sellerB, shopB);
    expect(m.issues).toContain("price_below_minimum");
    expect(m.visible).toBe(false);
    await catalog.setProductPrices(db, adminA, watch, [{ variantId: watchVariant, smartCents: LKR(2200) }], ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(1);
  });

  it("products that go back to review, or whose supplier is suspended, disappear from shops", async () => {
    const p = await catalog.getProduct(db, owner, watch);
    await catalog.updateProduct(db, owner, watch, {
      name: "Smart Watch v2", description: p!.product.description, categoryId: kettles,
      variants: p!.variants.map((v) => ({ id: v.id, sku: v.sku, optionLabel: v.optionLabel, costCents: v.costCents, recommendedCents: v.recommendedCents })),
    }, ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(0);
    expect((await market.myListings(db, sellerB, shopB))[0].issues).toEqual(["unavailable"]);
    await approveAt(db, adminA, watch, ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(1);
    await supplier.reviewSupplier(db, adminA, org, "suspend", "Paperwork expired", ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(0);
    expect(await market.discover(db, sellerB, shopB)).toHaveLength(0);
    await supplier.reviewSupplier(db, adminA, org, "reinstate", null, ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(1);
  });

  it("stock shown is on hand minus reserved", async () => {
    await db.update(inventoryBalances).set({ reserved: 5 }).where(eq(inventoryBalances.variantId, watchVariant));
    const [e] = await market.shopCatalogue(db, shopB);
    expect(e.product.variants[0].stock).toBe(95);
  });

  it("removing a listing hides it; adding again restores it", async () => {
    const [m] = await market.myListings(db, sellerB, shopB);
    await market.removeListing(db, sellerB, m.listing.id, ctx);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(0);
    expect(await market.myListings(db, sellerB, shopB)).toHaveLength(0);
    const again = await market.addListing(db, sellerB, shopB, watch, [{ variantId: watchVariant, priceCents: LKR(4000) }], ctx);
    expect(again).toBe(m.listing.id);
    expect(await market.shopCatalogue(db, shopB)).toHaveLength(1);
  });

  it("the main catalogue only sells variants with a suggested retail price at or above the minimum", async () => {
    const ids = (await market.marketplaceCatalogue(db)).map((p) => p.id);
    expect(ids).toContain(watch);
    expect(ids).not.toContain(mug); // no suggested retail price
  });

  it("a suspended shop disappears and can't be edited", async () => {
    await admin.reviewShop(db, adminA, shopB, "suspend", "Complaints under review", ctx);
    expect(await market.publicShop(db, "seller-b")).toBeNull();
    await expect(market.addListing(db, sellerB, shopB, mug, [], ctx)).rejects.toThrow(/suspended/);
    await admin.reviewShop(db, adminA, shopB, "reinstate", null, ctx);
  });
});

describe("shop settings", () => {
  const base: shopSvc.ShopSettings = { name: "Seller B Store", description: "Watches and more.", brandColor: "#123abc", contactPhone: "0771234567", whatsapp: "+94771234567", contactEmail: "hi@b.test", facebookUrl: "https://www.facebook.com/sellerb", instagramUrl: "", tiktokUrl: "", returnPolicy: "7 days, unused.", deliveryPolicy: "" };

  it("saves valid settings and records them", async () => {
    await shopSvc.updateShopSettings(db, sellerB, shopB, base, ctx);
    const shop = await market.publicShop(db, "seller-b");
    expect(shop).toMatchObject({ name: "Seller B Store", brandColor: "#123abc", whatsapp: "+94771234567", facebookUrl: "https://www.facebook.com/sellerb", instagramUrl: null });
  });

  it("only allows links to the named social sites over https", () => {
    const bad = (patch: Partial<shopSvc.ShopSettings>) => shopSvc.shopSettingsSchema.safeParse({ ...base, ...patch }).success;
    expect(bad({ facebookUrl: "https://evil.example/facebook.com" })).toBe(false);
    expect(bad({ facebookUrl: "http://www.facebook.com/x" })).toBe(false);
    expect(bad({ instagramUrl: "https://instagram.com.evil.test/x" })).toBe(false);
    expect(bad({ tiktokUrl: "https://www.tiktok.com/@shop" })).toBe(true);
    expect(bad({ brandColor: "red" })).toBe(false);
    expect(bad({ contactPhone: "12345" })).toBe(false);
  });

  it("other sellers and suppliers can't change it", async () => {
    await expect(shopSvc.updateShopSettings(db, sellerC, shopB, base, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(shopSvc.updateShopSettings(db, owner, shopB, base, ctx)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("a pending shop's images are private to its seller", async () => {
    await shopSvc.setShopImage(db, sellerC, shopC, "logo", "shops/logo.webp", ctx);
    expect(await shopSvc.shopImageFor(db, null, shopC, "logo")).toBeNull();
    expect(await shopSvc.shopImageFor(db, sellerB, shopC, "logo")).toBeNull();
    expect(await shopSvc.shopImageFor(db, sellerC, shopC, "logo")).toMatchObject({ key: "shops/logo.webp", public: false });
  });
});
