import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { testDb } from "../support/db";
import { approveAt } from "../support/approve";
import type { Db } from "@/server/db/open";
import { adminAlerts, emailOutbox, inventoryBalances, orderEvents, orderFinancials, orders, productImages, stockMovements, stockReservations, userRoles, users, warehouses } from "@/server/db/schema";
import { grantsOf, registerSeller, type Ctx } from "@/server/auth/service";
import { AccessDenied, type Role } from "@/server/auth/rbac";
import type { Actor } from "@/server/auth/actor";
import * as supplier from "@/server/supplier/service";
import * as catalog from "@/server/catalog/service";
import * as inventory from "@/server/inventory/service";
import * as admin from "@/server/admin/service";
import * as market from "@/server/marketplace/service";
import * as svc from "@/server/orders/service";
import * as ship from "@/server/logistics/service";
import * as wh from "@/server/warehouse/service";
import type { CustomerInput } from "@/server/orders/validation";

let db: Db, close: () => Promise<void>;
const ctx: Ctx = { ip: "10.9.0.4", userAgent: "vitest" };
const APP = "http://localhost:3100";
const SECRET = Buffer.alloc(32, 9);
const LKR = (n: number) => n * 100;
const customer: CustomerInput = { customerName: "Kamal Perera", customerPhone: "0771234567", customerPhone2: null, address: "12 Temple Road", city: "Kandy", district: "Kandy", postalCode: null, deliveryInstructions: null };
let n = 0;
const key = () => `test-key-${++n}-abcdefghijkl`;

let adminA: Actor, supportA: Actor, ownerA: Actor, ownerC: Actor, orgA: string, orgC: string, cat: string;
let sellerB: Actor, shopB: string, sellerC: Actor, shopC: string;
let watch: { id: string; variantId: string }, lamp: { id: string; variantId: string };

async function staff(email: string, role: Role): Promise<Actor> {
  const [u] = await db.insert(users).values({ email, fullName: role, status: "active" }).returning();
  await db.insert(userRoles).values({ userId: u.id, role });
  return { userId: u.id, grants: await grantsOf(db, u.id) };
}
async function supplierOrg(email: string, name: string) {
  const r = await supplier.registerSupplier(db, { fullName: name, email, phone: "0771234567", password: "supplier pass 1", businessName: name, district: "Colombo", address: "1 Main St", acceptTerms: true }, ctx, { appUrl: APP });
  let owner: Actor = { userId: r.userId, grants: await grantsOf(db, r.userId) };
  await supplier.addDocument(db, owner, r.organizationId, { kind: "business_registration", storageKey: "documents/x.pdf", fileName: "br.pdf", contentType: "application/pdf", bytes: 100 }, ctx);
  await supplier.submitForReview(db, owner, r.organizationId, ctx);
  await supplier.reviewSupplier(db, adminA, r.organizationId, "approve", null, ctx);
  owner = { userId: r.userId, grants: await grantsOf(db, r.userId) };
  await inventory.saveWarehouse(db, owner, r.organizationId, { code: "MAIN", name: "Main" }, ctx);
  return { owner, org: r.organizationId };
}
async function product(owner: Actor, org: string, name: string, sku: string, cost: number, stock: number, recommended: number | null = null) {
  const id = (await catalog.createProduct(db, owner, org, { name, description: `${name} for the order tests, with enough words.`, categoryId: cat, dispatchDays: 2, variants: [{ sku, optionLabel: "", costCents: cost, recommendedCents: recommended }] }, ctx))!;
  await db.insert(productImages).values({ productId: id, storageKey: `products/${sku}.webp`, contentType: "image/webp", width: 800, height: 800, bytes: 1000 });
  await catalog.submitProduct(db, owner, id, ctx);
  await approveAt(db, adminA, id, ctx);
  const p = await catalog.getProduct(db, owner, id);
  const [wh] = await db.select().from(warehouses).where(eq(warehouses.organizationId, org));
  if (stock) await inventory.adjustStock(db, owner, { variantId: p!.variants[0].id, warehouseId: wh.id, delta: stock, reason: "opening" }, ctx);
  return { id, variantId: p!.variants[0].id };
}
async function seller(email: string, handle: string, approve = true) {
  const r = await registerSeller(db, { fullName: "Seller " + handle, email, phone: "0771234567", password: "seller pass 1", shopName: "Shop " + handle, handle, district: "Kandy", acceptTerms: true }, ctx, { autoApprove: false, appUrl: APP });
  if (!r.ok) throw new Error(r.code);
  if (approve) await admin.reviewShop(db, adminA, r.value.shopId, "approve", null, ctx);
  return { actor: { userId: r.value.userId, grants: await grantsOf(db, r.value.userId) } as Actor, shop: r.value.shopId };
}
/** Stock in the supplier's own warehouse (not Smarttime's). */
const balance = async (variantId: string) => (await db.select({ b: inventoryBalances }).from(inventoryBalances).innerJoin(warehouses, eq(warehouses.id, inventoryBalances.warehouseId))
  .where(and(eq(inventoryBalances.variantId, variantId), isNotNull(warehouses.organizationId))))[0].b;
const orderById = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const checkout = (lines: svc.CartLineInput[], k = key()) => svc.placeCheckout(db, { lines, customer, idempotencyKey: k }, SECRET, ctx);
const groupOf = async (orderId: string, org: string) => (await svc.adminOrder(db, adminA, orderId)).groups.find((g) => g.g.organizationId === org)!.g;

beforeAll(async () => {
  ({ db, close } = await testDb());
  adminA = await staff("admin@p4.test", "platform_admin");
  supportA = await staff("support@p4.test", "support_officer");
  cat = (await catalog.saveCategory(db, adminA, { name: "Watches", slug: "watches" }, ctx)).id;
  ({ owner: ownerA, org: orgA } = await supplierOrg("a@p4.test", "Supplier A"));
  ({ owner: ownerC, org: orgC } = await supplierOrg("c@p4.test", "Supplier C"));
  // The brief's acceptance scenario: Smart Watch, supplier price 2,000, 100 units; Seller B sells it at 4,000.
  watch = await product(ownerA, orgA, "Smart Watch", "SW-1", LKR(2000), 100, LKR(3900));
  lamp = await product(ownerC, orgC, "Desk Lamp", "DL-1", LKR(1000), 10, LKR(1800));
  ({ actor: sellerB, shop: shopB } = await seller("b@p4.test", "seller-b"));
  ({ actor: sellerC, shop: shopC } = await seller("c-seller@p4.test", "seller-c"));
  await market.addListing(db, sellerB, shopB, watch.id, [{ variantId: watch.variantId, priceCents: LKR(4000) }], ctx);
  courierId = (await ship.createProvider(db, adminA, { name: "Test Courier", code: "test-courier", trackingUrl: null, phone: null, note: null }, ctx)).id;
});
let courierId: string;
/** Since Phase 5 a parcel is handed over only with a courier booking. */
const book = (owner: Actor, groupId: string) => ship.bookShipment(db, owner, groupId, { providerId: courierId }, ctx);
afterAll(async () => close());

describe("delivery settings", () => {
  it("ordering stays closed until Smarttime sets the delivery figures", async () => {
    await expect(checkout([{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }])).rejects.toThrow(/isn't open yet/);
  });
  it("only settings managers set them; the change is audited", async () => {
    await expect(svc.setDeliverySettings(db, sellerB, { costCents: LKR(350), chargeCents: 0 }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.setDeliverySettings(db, supportA, { costCents: LKR(350), chargeCents: 0 }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.setDeliverySettings(db, adminA, { costCents: LKR(350), chargeCents: 0 }, ctx);
    expect(await svc.deliverySettings(db)).toEqual({ costCents: LKR(350), chargeCents: 0 });
  });
});

describe("checkout (acceptance scenario)", () => {
  let orderId: string, accessKey: string, k: string;
  it("a customer buys one Smart Watch from Seller B, cash on delivery", async () => {
    k = key();
    const r = await checkout([{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }], k);
    expect(r.references).toHaveLength(1);
    orderId = r.orderIds[0]; accessKey = r.key;
    const o = await orderById(orderId);
    expect(o).toMatchObject({ shopId: shopB, channel: "shop", status: "pending_confirmation", paymentMethod: "cod", totalCents: LKR(4000), codAmountCents: LKR(4000), customerPhone: "0771234567" });
    expect(o.reference).toMatch(/^ST-[0-9A-Z]{8}$/);
    const [f] = await db.select().from(orderFinancials).where(eq(orderFinancials.orderId, orderId));
    expect(f).toMatchObject({ salesCents: LKR(4000), supplierCostCents: LKR(2000), platformMarginCents: LKR(200), deliveryCostCents: LKR(350), retailMarginCents: 0, sellerGrossCents: LKR(1800), sellerEstimatedCents: LKR(1450) });
    expect((await balance(watch.variantId)).reserved).toBe(0); // reserved when the seller confirms
    const mail = await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_new_seller"));
    expect(mail.map((m) => m.toAddress)).toContain("b@p4.test");
  });

  it("submitting the same checkout again creates nothing new", async () => {
    const again = await checkout([{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }], k);
    expect(again.orderIds).toEqual([orderId]);
    expect(again.key).toBe(accessKey);
    const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(orders);
    expect(c).toBe(1);
  });

  it("two identical submissions at the same moment create one order", async () => {
    const k2 = key(), line = [{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }];
    const [a, b] = await Promise.all([checkout(line, k2), checkout(line, k2)]);
    expect(a.orderIds).toEqual(b.orderIds);
    await svc.cancelOrder(db, adminA, a.orderIds[0], "test duplicate", ctx);
  });

  it("prices come from the database; changed prices, stock or availability send the cart back", async () => {
    const changed = await checkout([{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(100) }]).catch((e) => e);
    expect(changed).toBeInstanceOf(svc.CartChanged);
    expect(changed.lines[0]).toMatchObject({ problem: "price_changed", priceCents: LKR(4000) });
    const lampInShop = await checkout([{ shop: "seller-b", variantId: lamp.variantId, qty: 1 }]).catch((e) => e);
    expect(lampInShop.lines[0].problem).toBe("unavailable"); // not in Seller B's shop
    const lampMore = await checkout([{ shop: null, variantId: lamp.variantId, qty: 11 }]).catch((e) => e);
    expect(lampMore.lines[0]).toMatchObject({ problem: "not_enough", available: 10 });
    await expect(checkout([])).rejects.toThrow(/empty/);
  });

  it("the customer's page shows their order and no costs; a wrong key shows nothing", async () => {
    const [mine] = await svc.customerOrders(db, accessKey);
    expect(mine).toMatchObject({ status: "pending_confirmation", totalCents: LKR(4000), phoneEnd: "567", seller: { handle: "seller-b" } });
    const json = JSON.stringify(mine);
    expect(json).not.toMatch(/costCents|smartCents|margin|earning|seller(Gross|Estimated)/i);
    expect(await svc.customerOrders(db, "x".repeat(32))).toEqual([]);
  });

  it("only Seller B and Smarttime staff can see and act on it", async () => {
    await expect(svc.sellerOrder(db, sellerC, orderId)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.confirmOrder(db, sellerC, orderId, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.confirmOrder(db, ownerA, orderId, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.confirmOrder(db, sellerB, orderId, ctx)).rejects.toThrow(/Smarttime approves orders/); // the reseller can't approve
    await expect(svc.adminOrder(db, sellerB, orderId)).rejects.toBeInstanceOf(AccessDenied);
    expect((await svc.adminOrder(db, supportA, orderId)).order.id).toBe(orderId);
    expect((await svc.sellerOrders(db, sellerB, shopB, { tab: "confirm" })).list.map((x) => x.o.id)).toContain(orderId);
    await expect(svc.sellerOrders(db, sellerC, shopB)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("the seller's view shows the Smart Price and earnings, never the supplier price or Smarttime's margin", async () => {
    const v = await svc.sellerOrder(db, sellerB, orderId);
    expect(v.money).toEqual({ salesCents: LKR(4000), smartCents: LKR(2200), deliveryCostCents: LKR(350), deliveryChargeCents: 0, grossCents: LKR(1800), estimatedCents: LKR(1450) });
    expect(JSON.stringify(v.items)).not.toMatch(/cost/i);
  });

  it("Smarttime is told who sold it and the reseller's profit", async () => {
    const alerts = await db.select().from(adminAlerts).where(eq(adminAlerts.orderId, orderId));
    expect(alerts.find((a) => a.kind === "sale")).toMatchObject({ amountCents: LKR(1800), shopId: shopB });
    expect(alerts.find((a) => a.kind === "sale")!.title).toMatch(/sold: profit Rs 1,800/);
  });

  it("Smarttime approves: one unit reserved, the supplier is told", async () => {
    await svc.confirmOrder(db, supportA, orderId, ctx);
    expect(await orderById(orderId)).toMatchObject({ status: "stock_reserved", paymentStatus: "cod_awaiting_collection" });
    expect(await balance(watch.variantId)).toMatchObject({ onHand: 100, reserved: 1 });
    const [w] = await market.loadSellable(db, { productIds: [watch.id] });
    expect(w.variants[0].stock).toBe(99);
    expect((await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_new_supplier"))).map((m) => m.toAddress)).toContain("a@p4.test");
    await expect(svc.confirmOrder(db, supportA, orderId, ctx)).rejects.toThrow(/already confirmed/);
    expect((await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_approved_seller"))).length).toBeGreaterThan(0);
  });

  it("the order is in Supplier A's queue only, with the warehouse to pick from", async () => {
    const q = await svc.supplierQueue(db, ownerA, orgA, "to_pick");
    const g = q.groups.find((x) => x.g.orderId === orderId)!;
    expect(g.items[0]).toMatchObject({ sku: "SW-1", qty: 1, from: [{ qty: 1, warehouse: "MAIN" }] });
    expect(g.g.dueBy).not.toBeNull(); // 2 dispatch days
    expect(JSON.stringify(g)).not.toMatch(/price|cost|earning/i);
    expect((await svc.supplierQueue(db, ownerC, orgC, "to_pick")).groups).toHaveLength(0);
    await expect(svc.supplierQueue(db, ownerC, orgA)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.supplierGroup(db, sellerB, g.g.id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("picking, packing and dispatch go one step at a time; stock leaves exactly once", async () => {
    const g = await groupOf(orderId, orgA);
    await expect(svc.advanceGroup(db, ownerA, g.id, "pack", ctx)).rejects.toThrow(/already moved on/);
    await expect(svc.advanceGroup(db, ownerC, g.id, "start_picking", ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.advanceGroup(db, sellerB, g.id, "start_picking", ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.advanceGroup(db, ownerA, g.id, "start_picking", ctx);
    expect((await orderById(orderId)).status).toBe("processing");
    await svc.advanceGroup(db, ownerA, g.id, "pack", ctx);
    expect((await orderById(orderId)).status).toBe("packed");
    await svc.advanceGroup(db, ownerA, g.id, "ready", ctx);
    expect((await orderById(orderId)).status).toBe("ready_for_dispatch");
    await expect(svc.advanceGroup(db, ownerA, g.id, "dispatch", ctx)).rejects.toThrow(/Book a courier/);
    await book(ownerA, g.id);
    await svc.advanceGroup(db, ownerA, g.id, "dispatch", ctx);
    expect((await orderById(orderId)).status).toBe("dispatched");
    expect(await balance(watch.variantId)).toMatchObject({ onHand: 99, reserved: 0 });
    await expect(svc.advanceGroup(db, ownerA, g.id, "dispatch", ctx)).rejects.toThrow(/already moved on/);
    const moves = await db.select().from(stockMovements).where(and(eq(stockMovements.variantId, watch.variantId), eq(stockMovements.reason, "dispatch")));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ delta: -1, balanceAfter: 99 });
    expect(await balance(watch.variantId)).toMatchObject({ onHand: 99, reserved: 0 });
    await expect(svc.cancelOrder(db, sellerB, orderId, "changed mind", ctx)).rejects.toThrow(/dispatched/);
  });

  it("keeps a complete, unchangeable history", async () => {
    const types = (await db.select().from(orderEvents).where(eq(orderEvents.orderId, orderId))).map((e) => e.type);
    expect(types).toEqual(["placed", "confirmed", "stock_reserved", "parcel_processing", "status_changed", "parcel_packed", "status_changed", "parcel_ready_for_dispatch", "status_changed", "shipment_booked", "parcel_dispatched", "status_changed"]);
    const blocked = async (q: ReturnType<typeof sql>) => String(((await db.execute(q).catch((e) => e)) as { cause?: Error }).cause?.message);
    expect(await blocked(sql`UPDATE order_events SET note = 'x'`)).toMatch(/append-only/);
    expect(await blocked(sql`DELETE FROM order_events`)).toMatch(/append-only/);
  });

  it("a later price change doesn't change the order's figures", async () => {
    await catalog.setProductPrices(db, adminA, watch.id, [{ variantId: watch.variantId, smartCents: LKR(2300) }], ctx);
    const [f] = await db.select().from(orderFinancials).where(eq(orderFinancials.orderId, orderId));
    expect(f.platformMarginCents).toBe(LKR(200));
    await catalog.setProductPrices(db, adminA, watch.id, [{ variantId: watch.variantId, smartCents: LKR(2200) }], ctx);
  });
});

describe("stock reservation", () => {
  let scarce: { id: string; variantId: string };
  beforeAll(async () => {
    scarce = await product(ownerA, orgA, "Limited Watch", "LW-1", LKR(1000), 3, LKR(2000));
    await market.addListing(db, sellerB, shopB, scarce.id, [{ variantId: scarce.variantId, priceCents: LKR(2500) }], ctx);
  });

  it("confirming with too little stock marks the order out of stock; it can be confirmed once stock is free", async () => {
    const a = (await checkout([{ shop: "seller-b", variantId: scarce.variantId, qty: 2 }])).orderIds[0];
    const b = (await checkout([{ shop: "seller-b", variantId: scarce.variantId, qty: 2 }])).orderIds[0];
    await svc.confirmOrder(db, supportA, a, ctx);
    await expect(svc.confirmOrder(db, supportA, b, ctx)).rejects.toThrow(/Not enough stock of Limited Watch at the supplier: 1 of 2/);
    expect((await orderById(b)).status).toBe("out_of_stock");
    await expect(svc.cancelOrder(db, sellerB, a, "", ctx)).rejects.toThrow(/why/);
    await svc.cancelOrder(db, sellerB, a, "Customer cancelled", ctx);
    expect(await balance(scarce.variantId)).toMatchObject({ onHand: 3, reserved: 0 });
    expect((await db.select().from(stockReservations).where(eq(stockReservations.variantId, scarce.variantId)))[0].status).toBe("released");
    await svc.confirmOrder(db, supportA, b, ctx);
    expect(await balance(scarce.variantId)).toMatchObject({ onHand: 3, reserved: 2 });
    await svc.cancelOrder(db, sellerB, b, "test cleanup", ctx);
  });

  it("confirmations at the same moment never reserve more than is on hand", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await checkout([{ shop: "seller-b", variantId: scarce.variantId, qty: 2 }])).orderIds[0]);
    const results = await Promise.allSettled(ids.map((id) => svc.confirmOrder(db, supportA, id, ctx)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const b = await balance(scarce.variantId);
    expect(b.reserved).toBe(2);
    expect(b.reserved).toBeLessThanOrEqual(b.onHand);
    for (const id of ids) await svc.cancelOrder(db, adminA, id, "test cleanup", ctx);
    expect((await balance(scarce.variantId)).reserved).toBe(0);
  });

  it("a supplier can report a problem (hold) but not resume; work stops until the seller resumes", async () => {
    const id = (await checkout([{ shop: "seller-b", variantId: scarce.variantId, qty: 1 }])).orderIds[0];
    await svc.confirmOrder(db, supportA, id, ctx);
    const g = await groupOf(id, orgA);
    await expect(svc.holdOrder(db, ownerC, id, "not mine", ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.holdOrder(db, ownerA, id, "Box damaged, checking stock", ctx);
    expect(await orderById(id)).toMatchObject({ status: "on_hold", heldFrom: "stock_reserved" });
    expect((await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_held_seller"))).length).toBe(1);
    await expect(svc.advanceGroup(db, ownerA, g.id, "start_picking", ctx)).rejects.toThrow(/on hold/);
    await expect(svc.resumeOrder(db, ownerA, id, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.resumeOrder(db, sellerB, id, ctx);
    expect(await orderById(id)).toMatchObject({ status: "stock_reserved", heldFrom: null });
    await svc.cancelOrder(db, sellerB, id, "test cleanup", ctx);
    await expect(svc.advanceGroup(db, ownerA, g.id, "start_picking", ctx)).rejects.toThrow(/cancelled/);
  });
});

describe("Smarttime catalogue orders with two suppliers", () => {
  let id: string;
  it("one order, one parcel per supplier, Smarttime's figures kept apart from sellers'", async () => {
    const r = await checkout([{ shop: null, variantId: watch.variantId, qty: 1, shownCents: LKR(3900) }, { shop: null, variantId: lamp.variantId, qty: 2, shownCents: LKR(1800) }]);
    id = r.orderIds[0];
    const d = await svc.adminOrder(db, adminA, id);
    expect(d.order).toMatchObject({ shopId: null, channel: "marketplace", totalCents: LKR(3900 + 3600) });
    expect(d.groups).toHaveLength(2);
    expect(d.financials).toMatchObject({ salesCents: LKR(7500), supplierCostCents: LKR(4000), platformMarginCents: LKR(600), retailMarginCents: LKR(2900), deliveryCostCents: LKR(700), sellerGrossCents: 0, sellerEstimatedCents: 0 });
    expect(d.groups.map((g) => g.g.codAmountCents).sort()).toEqual([LKR(3600), LKR(3900)]);
  });

  it("only staff confirm them; each supplier sees only its own parcel", async () => {
    await expect(svc.confirmOrder(db, sellerB, id, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.confirmOrder(db, supportA, id, ctx);
    const a = (await svc.supplierQueue(db, ownerA, orgA, "to_pick")).groups.find((g) => g.g.orderId === id)!;
    const c = (await svc.supplierQueue(db, ownerC, orgC, "to_pick")).groups.find((g) => g.g.orderId === id)!;
    expect(a.items.map((i) => i.sku)).toEqual(["SW-1"]);
    expect(c.items.map((i) => i.sku)).toEqual(["DL-1"]);
  });

  it("the order follows its slowest parcel; once one parcel has left it can't be cancelled", async () => {
    const ga = await groupOf(id, orgA);
    for (const step of ["start_picking", "pack", "ready"] as const) await svc.advanceGroup(db, ownerA, ga.id, step, ctx);
    await book(ownerA, ga.id);
    await svc.advanceGroup(db, ownerA, ga.id, "dispatch", ctx);
    expect((await orderById(id)).status).toBe("processing");
    await expect(svc.cancelOrder(db, adminA, id, "test", ctx)).rejects.toThrow(/dispatched/);
    const gc = await groupOf(id, orgC);
    for (const step of ["start_picking", "pack", "ready"] as const) await svc.advanceGroup(db, ownerC, gc.id, step, ctx);
    expect((await orderById(id)).status).toBe("ready_for_dispatch");
    await book(ownerC, gc.id);
    await svc.advanceGroup(db, ownerC, gc.id, "dispatch", ctx);
    expect((await orderById(id)).status).toBe("dispatched");
  });
});

describe("manual orders", () => {
  const base = { channel: "whatsapp" as const, customer, sellerNote: "Asked for gift wrap" };
  it("refuses prices below the lowest allowed, and orders bigger than the stock (creating nothing)", async () => {
    const before = (await db.select({ c: sql<number>`count(*)::int` }).from(orders))[0].c;
    await expect(svc.createManualOrder(db, sellerB, shopB, { ...base, idempotencyKey: key(), lines: [{ variantId: watch.variantId, qty: 1, priceCents: LKR(2100) }] }, SECRET, ctx)).rejects.toThrow(/lowest price for Smart Watch is Rs 2,200/);
    const scarceOptions = (await svc.manualOrderOptions(db, sellerB, shopB)).find((o) => o.sku === "LW-1")!;
    await expect(svc.createManualOrder(db, sellerB, shopB, { ...base, idempotencyKey: key(), lines: [{ variantId: scarceOptions.variantId, qty: 5, priceCents: LKR(2500) }] }, SECRET, ctx)).rejects.toThrow(/Not enough stock/);
    expect((await db.select({ c: sql<number>`count(*)::int` }).from(orders))[0].c).toBe(before);
  });

  it("creates an order waiting for Smarttime's approval, at the seller's price, once per submission; a changed price is reported", async () => {
    const k = key();
    const reservedBefore = (await balance(watch.variantId)).reserved;
    const o = await svc.createManualOrder(db, sellerB, shopB, { ...base, idempotencyKey: k, lines: [{ variantId: watch.variantId, qty: 2, priceCents: LKR(3500) }] }, SECRET, ctx);
    expect(o).toMatchObject({ channel: "whatsapp", status: "pending_confirmation", totalCents: LKR(7000), sellerNote: "Asked for gift wrap", createdBy: sellerB.userId });
    expect((await balance(watch.variantId)).reserved).toBe(reservedBefore); // nothing reserved until approved
    const again = await svc.createManualOrder(db, sellerB, shopB, { ...base, idempotencyKey: k, lines: [{ variantId: watch.variantId, qty: 2, priceCents: LKR(3500) }] }, SECRET, ctx);
    expect(again.id).toBe(o.id);
    const alerts = await db.select().from(adminAlerts).where(eq(adminAlerts.orderId, o.id));
    expect(alerts.map((a) => a.kind).sort()).toEqual(["price_changed", "sale"]);
    expect(alerts.find((a) => a.kind === "price_changed")!.body).toMatch(/sold at Rs 3,500/);
    await svc.confirmOrder(db, supportA, o.id, ctx);
    expect((await balance(watch.variantId)).reserved).toBe(reservedBefore + 2);
    const v = await svc.sellerOrder(db, sellerB, o.id);
    expect(v.money).toMatchObject({ salesCents: LKR(7000), smartCents: LKR(4400), grossCents: LKR(2600), estimatedCents: LKR(2250) });
    expect((await svc.customerOrders(db, svc.orderAccessKey(SECRET, k)))[0].reference).toBe(o.reference);
  });

  it("other sellers, suppliers and unapproved shops can't create them", async () => {
    const line = [{ variantId: watch.variantId, qty: 1, priceCents: LKR(4000) }];
    await expect(svc.createManualOrder(db, sellerC, shopB, { ...base, idempotencyKey: key(), lines: line }, SECRET, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.createManualOrder(db, ownerA, shopB, { ...base, idempotencyKey: key(), lines: line }, SECRET, ctx)).rejects.toBeInstanceOf(AccessDenied);
    const { actor, shop } = await seller("d@p4.test", "seller-d", false);
    await expect(svc.createManualOrder(db, actor, shop, { ...base, idempotencyKey: key(), lines: line }, SECRET, ctx)).rejects.toThrow(/approved/);
    await expect(svc.createManualOrder(db, sellerC, shopC, { ...base, idempotencyKey: key(), lines: line }, SECRET, ctx)).rejects.toThrow(/no longer available/); // not in Seller C's shop
  });
});

describe("Smarttime's own warehouse", () => {
  let item: { id: string; variantId: string };
  beforeAll(async () => {
    item = await product(ownerA, orgA, "Desk Lamp", "DL-1", LKR(1000), 5, LKR(2500));
    await market.addListing(db, sellerB, shopB, item.id, [{ variantId: item.variantId, priceCents: LKR(2500) }], ctx);
  });

  it("only staff add stock to it; the supplier never sees it in their stock", async () => {
    await expect(wh.adjustSmarttimeStock(db, ownerA, { variantId: item.variantId, delta: 3 }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(wh.adjustSmarttimeStock(db, supportA, { variantId: item.variantId, delta: -1 }, ctx)).rejects.toThrow(/why/);
    expect(await wh.adjustSmarttimeStock(db, supportA, { variantId: item.variantId, delta: 3 }, ctx)).toBe(3);
    const rows = await inventory.inventoryFor(db, ownerA, orgA);
    expect(rows.filter((r) => r.variantId === item.variantId).map((r) => r.onHand)).toEqual([5]);
    const [p] = await market.loadSellable(db, { productIds: [item.id] });
    expect(p.variants[0].stock).toBe(8); // resellers can sell what either place holds
    const cat = await wh.adminCatalogue(db, adminA, { stock: "smarttime" });
    expect(cat.items.find((x) => x.id === item.id)).toMatchObject({ supplierStock: 5, smarttimeStock: 3 });
  });

  it("an order approved from Smarttime's warehouse reserves there, is packed by staff, and stays out of the supplier's queue", async () => {
    const id = (await checkout([{ shop: "seller-b", variantId: item.variantId, qty: 2 }])).orderIds[0];
    const g = await groupOf(id, orgA);
    await svc.confirmOrder(db, supportA, id, ctx, { [g.id]: "smarttime" });
    const [whRow] = await db.select().from(warehouses).where(eq(warehouses.code, wh.SMARTTIME_WAREHOUSE));
    expect((await db.select().from(inventoryBalances).where(and(eq(inventoryBalances.variantId, item.variantId), eq(inventoryBalances.warehouseId, whRow.id))))[0]).toMatchObject({ onHand: 3, reserved: 2 });
    expect((await svc.supplierQueue(db, ownerA, orgA, "to_pick")).groups.some((x) => x.g.id === g.id)).toBe(false);
    expect((await svc.smarttimeQueue(db, supportA, "to_pick")).groups.some((x) => x.g.id === g.id)).toBe(true);
    await expect(svc.smarttimeQueue(db, ownerA)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.supplierGroup(db, ownerA, g.id)).rejects.toBeInstanceOf(AccessDenied);
    await expect(svc.advanceGroup(db, ownerA, g.id, "start_picking", ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.advanceGroup(db, supportA, g.id, "start_picking", ctx);
    await svc.advanceGroup(db, supportA, g.id, "pack", ctx);
    await expect(book(ownerA, g.id)).rejects.toBeInstanceOf(AccessDenied);
    await book(supportA, g.id);
    await svc.advanceGroup(db, supportA, g.id, "ready", ctx);
    await svc.advanceGroup(db, supportA, g.id, "dispatch", ctx);
    expect((await db.select().from(inventoryBalances).where(and(eq(inventoryBalances.variantId, item.variantId), eq(inventoryBalances.warehouseId, whRow.id))))[0]).toMatchObject({ onHand: 1, reserved: 0 });
    expect(await balance(item.variantId)).toMatchObject({ onHand: 5, reserved: 0 }); // the supplier's own stock is untouched
  });

  it("can't ship from the warehouse without enough there", async () => {
    const id = (await checkout([{ shop: "seller-b", variantId: item.variantId, qty: 3 }])).orderIds[0];
    const g = await groupOf(id, orgA);
    await expect(svc.confirmOrder(db, supportA, id, ctx, { [g.id]: "smarttime" })).rejects.toThrow(/in Smarttime's warehouse: 1 of 3/);
    await svc.confirmOrder(db, supportA, id, ctx, { [g.id]: "supplier" });
    expect(await balance(item.variantId)).toMatchObject({ onHand: 5, reserved: 3 });
    await svc.cancelOrder(db, adminA, id, "test cleanup", ctx);
  });
});
