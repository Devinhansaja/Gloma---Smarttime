import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { testDb } from "../support/db";
import { approveAt } from "../support/approve";
import type { Db } from "@/server/db/open";
import { auditLogs, courierEvents, courierProviders, emailOutbox, fulfilmentGroups, inventoryBalances, orders, productImages, shipments, userRoles, users, warehouses } from "@/server/db/schema";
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
import type { CustomerInput } from "@/server/orders/validation";

let db: Db, close: () => Promise<void>;
const ctx: Ctx = { ip: "10.9.0.5", userAgent: "vitest" };
const APP = "http://localhost:3100";
const SECRET = Buffer.alloc(32, 7);
const LKR = (n: number) => n * 100;
const customer: CustomerInput = { customerName: "Kamal Perera", customerPhone: "0771234567", customerPhone2: null, address: "12 Temple Road", city: "Kandy", district: "Kandy", postalCode: null, deliveryInstructions: null };
let n = 0;
const key = () => `p5-key-${++n}-abcdefghijklm`;
/** A fixed clock for the tracking tests: updates are "now", a few minutes apart. */
const T0 = Math.floor((Date.now() - 6 * 3600_000) / 60_000) * 60_000;
const at = (min: number) => new Date(T0 + min * 60_000);
const ctxAt = (min: number): Ctx => ({ ...ctx, now: at(min) });

let adminA: Actor, supportA: Actor, ownerA: Actor, ownerC: Actor, orgA: string, orgC: string, cat: string;
let sellerB: Actor, shopB: string;
let watch: { id: string; variantId: string }, lamp: { id: string; variantId: string };
let manualCourier: string, sandboxCourier: string;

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
  const id = (await catalog.createProduct(db, owner, org, { name, description: `${name} for the shipping tests, with enough words.`, categoryId: cat, dispatchDays: 2, variants: [{ sku, optionLabel: "", costCents: cost, recommendedCents: recommended }] }, ctx))!;
  await db.insert(productImages).values({ productId: id, storageKey: `products/${sku}.webp`, contentType: "image/webp", width: 800, height: 800, bytes: 1000 });
  await catalog.submitProduct(db, owner, id, ctx);
  await approveAt(db, adminA, id, ctx);
  const p = await catalog.getProduct(db, owner, id);
  const [wh] = await db.select().from(warehouses).where(eq(warehouses.organizationId, org));
  if (stock) await inventory.adjustStock(db, owner, { variantId: p!.variants[0].id, warehouseId: wh.id, delta: stock, reason: "opening" }, ctx);
  return { id, variantId: p!.variants[0].id };
}
const orderById = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const shipmentOf = async (groupId: string) => (await db.select().from(shipments).where(and(eq(shipments.groupId, groupId), sql`${shipments.status} <> 'cancelled'`)))[0];
const groupOf = async (orderId: string, org: string) => (await db.select().from(fulfilmentGroups).where(and(eq(fulfilmentGroups.orderId, orderId), eq(fulfilmentGroups.organizationId, org))))[0];

/** A confirmed shop order for one watch, packed and ready: returns the order and its parcel. */
async function readyOrder(phone2: string | null = null) {
  const r = await svc.placeCheckout(db, { lines: [{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }], customer: { ...customer, customerPhone2: phone2 }, idempotencyKey: key() }, SECRET, ctx);
  const id = r.orderIds[0];
  await svc.confirmOrder(db, supportA, id, ctx);
  const g = await groupOf(id, orgA);
  for (const s of ["start_picking", "pack", "ready"] as const) await svc.advanceGroup(db, ownerA, g.id, s, ctx);
  return { id, g, key: r.key };
}
/** …then booked with the manual courier and handed over at minute 0. */
async function sentOrder(tracking?: string) {
  const o = await readyOrder();
  const s = await ship.bookShipment(db, ownerA, o.g.id, { providerId: manualCourier, trackingNumber: tracking }, ctx);
  await svc.advanceGroup(db, ownerA, o.g.id, "dispatch", ctxAt(0));
  return { ...o, s };
}

beforeAll(async () => {
  ({ db, close } = await testDb());
  adminA = await staff("admin@p5.test", "platform_admin");
  supportA = await staff("support@p5.test", "support_officer");
  cat = (await catalog.saveCategory(db, adminA, { name: "Watches", slug: "watches" }, ctx)).id;
  ({ owner: ownerA, org: orgA } = await supplierOrg("a@p5.test", "Supplier A"));
  ({ owner: ownerC, org: orgC } = await supplierOrg("c@p5.test", "Supplier C"));
  watch = await product(ownerA, orgA, "Smart Watch", "SW-1", LKR(2000), 100, LKR(3900));
  lamp = await product(ownerC, orgC, "Desk Lamp", "DL-1", LKR(1000), 10, LKR(1800));
  const r = await registerSeller(db, { fullName: "Seller B", email: "b@p5.test", phone: "0771234567", password: "seller pass 1", shopName: "Shop B", handle: "seller-b", district: "Kandy", acceptTerms: true }, ctx, { autoApprove: false, appUrl: APP });
  if (!r.ok) throw new Error(r.code);
  await admin.reviewShop(db, adminA, r.value.shopId, "approve", null, ctx);
  sellerB = { userId: r.value.userId, grants: await grantsOf(db, r.value.userId) }; shopB = r.value.shopId;
  await market.addListing(db, sellerB, shopB, watch.id, [{ variantId: watch.variantId, priceCents: LKR(4000) }], ctx);
  await svc.setDeliverySettings(db, adminA, { costCents: LKR(350), chargeCents: 0 }, ctx);
  // The sandbox courier is only ever seeded (never created through the admin screen).
  sandboxCourier = (await db.insert(courierProviders).values({ code: "sandbox", name: "Test courier (sandbox)", kind: "sandbox" }).returning())[0].id;
});
afterAll(async () => { vi.unstubAllEnvs(); await close(); });

describe("couriers", () => {
  it("only courier managers add couriers, and the details are checked", async () => {
    const ok = { name: "City Courier (test)", code: "city-test", trackingUrl: "https://courier.example/track?n={tracking}", phone: "011 234 5678", note: null };
    for (const who of [sellerB, ownerA, supportA]) await expect(ship.createProvider(db, who, ok, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(ship.createProvider(db, adminA, { ...ok, code: "City Courier" }, ctx)).rejects.toThrow(/lower-case/);
    await expect(ship.createProvider(db, adminA, { ...ok, trackingUrl: "http://courier.example/{tracking}" }, ctx)).rejects.toThrow(/https/);
    await expect(ship.createProvider(db, adminA, { ...ok, trackingUrl: "https://courier.example/track" }, ctx)).rejects.toThrow(/\{tracking\}/);
    manualCourier = (await ship.createProvider(db, adminA, ok, ctx)).id;
    await expect(ship.createProvider(db, adminA, ok, ctx)).rejects.toThrow(/already uses/);
    const [p] = await db.select().from(courierProviders).where(eq(courierProviders.id, manualCourier));
    expect(p.kind).toBe("manual"); // couriers added here are never API or sandbox couriers
  });

  it("a switched-off courier can't be chosen; the sandbox courier disappears in production", async () => {
    const extra = await ship.createProvider(db, adminA, { name: "Old Courier", code: "old-test", trackingUrl: null, phone: null, note: null }, ctx);
    await ship.setProviderActive(db, adminA, extra.id, false, ctx);
    const names = (await ship.activeProviders(db)).map((p) => p.code);
    expect(names).toEqual(expect.arrayContaining(["city-test", "sandbox"]));
    expect(names).not.toContain("old-test");
    vi.stubEnv("NODE_ENV", "production");
    expect((await ship.activeProviders(db)).map((p) => p.code)).not.toContain("sandbox");
    vi.unstubAllEnvs();
  });
});

describe("booking and handover", () => {
  it("a parcel is booked only when packed, by its own supplier or staff", async () => {
    const r = await svc.placeCheckout(db, { lines: [{ shop: "seller-b", variantId: watch.variantId, qty: 1, shownCents: LKR(4000) }], customer, idempotencyKey: key() }, SECRET, ctx);
    await svc.confirmOrder(db, supportA, r.orderIds[0], ctx);
    const g = await groupOf(r.orderIds[0], orgA);
    await expect(ship.bookShipment(db, ownerA, g.id, { providerId: manualCourier }, ctx)).rejects.toThrow(/Pack the parcel/);
    await svc.advanceGroup(db, ownerA, g.id, "start_picking", ctx);
    await svc.advanceGroup(db, ownerA, g.id, "pack", ctx);
    for (const who of [ownerC, sellerB]) await expect(ship.bookShipment(db, who, g.id, { providerId: manualCourier }, ctx)).rejects.toBeInstanceOf(AccessDenied);
    const s = await ship.bookShipment(db, supportA, g.id, { providerId: manualCourier, trackingNumber: " cd 1234 5678 " }, ctx);
    expect(s).toMatchObject({ status: "booked", trackingNumber: "CD12345678", codAmountCents: LKR(4000) });
    await expect(ship.bookShipment(db, ownerA, g.id, { providerId: manualCourier }, ctx)).rejects.toThrow(/already booked/);
  });

  it("a waybill number is used once per courier; without one, Smarttime's own number is used", async () => {
    const o = await readyOrder();
    await expect(ship.bookShipment(db, ownerA, o.g.id, { providerId: manualCourier, trackingNumber: "CD12345678" }, ctx)).rejects.toThrow(/already on another parcel/);
    await expect(ship.bookShipment(db, ownerA, o.g.id, { providerId: manualCourier, trackingNumber: "a b" }, ctx)).rejects.toThrow(/4 to 40/);
    const s = await ship.bookShipment(db, ownerA, o.g.id, { providerId: manualCourier }, ctx);
    expect(s.trackingNumber).toBe(`${(await orderById(o.id)).reference}-1`);
  });

  it("a booking can be cancelled and redone until the parcel is handed over", async () => {
    const o = await readyOrder();
    const s1 = await ship.bookShipment(db, ownerA, o.g.id, { providerId: manualCourier, trackingNumber: "WRONG-001" }, ctx);
    await expect(ship.cancelBooking(db, ownerA, s1.id, "", ctx)).rejects.toThrow(/Say why/);
    await ship.cancelBooking(db, ownerA, s1.id, "wrong courier", ctx);
    const s2 = await ship.bookShipment(db, ownerA, o.g.id, { providerId: sandboxCourier }, ctx);
    expect(s2.trackingNumber).toMatch(/^SBX\d{10}$/);
    await svc.advanceGroup(db, ownerA, o.g.id, "dispatch", ctx);
    await expect(ship.cancelBooking(db, ownerA, s2.id, "too late", ctx)).rejects.toThrow(/hasn't been handed/);
  });

  it("the sandbox courier is refused in production", async () => {
    const o = await readyOrder();
    vi.stubEnv("NODE_ENV", "production");
    await expect(ship.bookShipment(db, ownerA, o.g.id, { providerId: sandboxCourier }, ctx)).rejects.toThrow(/test courier/);
    vi.unstubAllEnvs();
  });

  it("handing over marks the shipment dispatched, takes the stock once and tells the seller with the waybill", async () => {
    const before = (await db.select().from(inventoryBalances).where(eq(inventoryBalances.variantId, watch.variantId)))[0];
    const o = await sentOrder("HAND-0001");
    const s = await shipmentOf(o.g.id);
    expect(s).toMatchObject({ status: "dispatched", trackingNumber: "HAND-0001" });
    expect((await orderById(o.id)).status).toBe("dispatched");
    const after = (await db.select().from(inventoryBalances).where(eq(inventoryBalances.variantId, watch.variantId)))[0];
    expect(after.onHand).toBe(before.onHand - 1);
    const mail = await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_dispatched_seller"));
    expect(mail.some((m) => m.bodyText.includes("HAND-0001") && m.toAddress === "b@p5.test")).toBe(true);
  });
});

describe("tracking updates", () => {
  let o: Awaited<ReturnType<typeof sentOrder>>, sid: string;
  beforeAll(async () => { o = await sentOrder("TRK-1000"); sid = o.s.id; });

  it("only the supplier who sent it, or staff, record updates", async () => {
    for (const who of [ownerC, sellerB]) await expect(ship.recordTracking(db, who, sid, { status: "in_transit", occurredAt: at(10) }, ctxAt(11))).rejects.toBeInstanceOf(AccessDenied);
  });

  it("in transit, out for delivery: the order follows", async () => {
    expect(await ship.recordTracking(db, ownerA, sid, { status: "in_transit", occurredAt: at(10), location: "Colombo hub" }, ctxAt(11))).toBe("applied");
    expect((await orderById(o.id)).status).toBe("in_transit");
    expect(await ship.recordTracking(db, supportA, sid, { status: "in_transit", occurredAt: at(20), location: "Kandy hub" }, ctxAt(21))).toBe("same");
    await ship.recordTracking(db, ownerA, sid, { status: "out_for_delivery", occurredAt: at(30) }, ctxAt(31));
    expect((await orderById(o.id)).status).toBe("out_for_delivery");
  });

  it("refuses times in the future, updates older than the last one and the same update twice", async () => {
    await expect(ship.recordTracking(db, ownerA, sid, { status: "delivered", occurredAt: at(60) }, ctxAt(31))).rejects.toThrow(/future/);
    await expect(ship.recordTracking(db, ownerA, sid, { status: "delivered", occurredAt: at(5) }, ctxAt(32))).rejects.toThrow(/later update/);
    await expect(ship.recordTracking(db, ownerA, sid, { status: "out_for_delivery", occurredAt: at(30) }, ctxAt(32))).rejects.toThrow(/already recorded/);
  });

  it("times are compared to the minute, as people and reports give them", async () => {
    const x = await sentOrder("MINUTE-01"); // handed over at exactly minute 0
    const handedAt = new Date(+at(0) + 40_000);
    await db.update(shipments).set({ lastEventAt: handedAt }).where(eq(shipments.id, x.s.id)); // as if handed over at 0:40
    expect(await ship.recordTracking(db, ownerA, x.s.id, { status: "in_transit", occurredAt: at(0) }, ctxAt(1))).toBe("applied");
    expect((await shipmentOf(x.g.id)).lastEventAt?.getTime()).toBe(handedAt.getTime()); // never moves back
    await expect(ship.recordTracking(db, ownerA, x.s.id, { status: "out_for_delivery", occurredAt: new Date(+at(0) - 60_000) }, ctxAt(1))).rejects.toThrow(/later update/);
  });

  it("a failed attempt shows on the order and tells the seller; the courier can try again", async () => {
    await ship.recordTracking(db, ownerA, sid, { status: "failed_attempt", occurredAt: at(40), note: "Customer not at home" }, ctxAt(41));
    expect((await orderById(o.id)).status).toBe("delivery_failed");
    expect((await shipmentOf(o.g.id)).attempts).toBe(1);
    const mail = await db.select().from(emailOutbox).where(eq(emailOutbox.template, "order_delivery_failed_seller"));
    expect(mail.at(-1)?.bodyText).toContain("Customer not at home");
    await ship.recordTracking(db, ownerA, sid, { status: "out_for_delivery", occurredAt: at(50) }, ctxAt(51));
    expect((await orderById(o.id)).status).toBe("out_for_delivery");
  });

  it("delivered: the order is delivered, the courier holds the cash, and the shipment is closed", async () => {
    await ship.recordTracking(db, ownerA, sid, { status: "delivered", occurredAt: at(60), receivedBy: "K. Perera" }, ctxAt(61));
    const ord = await orderById(o.id);
    expect(ord).toMatchObject({ status: "delivered", paymentStatus: "cod_collected" });
    expect(await shipmentOf(o.g.id)).toMatchObject({ status: "delivered", receivedBy: "K. Perera" });
    expect((await groupOf(o.id, orgA)).deliveredAt?.getTime()).toBe(at(60).getTime());
    await expect(ship.recordTracking(db, ownerA, sid, { status: "in_transit", occurredAt: at(70) }, ctxAt(71))).rejects.toThrow(/closed/);
  });

  it("the tracking history can't be changed", async () => {
    const evs = await db.select().from(courierEvents).where(eq(courierEvents.shipmentId, sid));
    expect(evs.map((e) => e.status)).toEqual(["booked", "dispatched", "in_transit", "in_transit", "out_for_delivery", "failed_attempt", "out_for_delivery", "delivered"]);
    const blocked = async (q: ReturnType<typeof sql>) => String(((await db.execute(q).catch((e) => e)) as { cause?: Error }).cause?.message);
    expect(await blocked(sql`UPDATE courier_events SET note = 'x'`)).toMatch(/append-only/);
    expect(await blocked(sql`DELETE FROM courier_events`)).toMatch(/append-only/);
  });

  it("the customer sees the courier, waybill and last update, but no notes or names", async () => {
    const [c] = await svc.customerOrders(db, o.key);
    expect(c.shipments).toEqual([{ courier: "City Courier (test)", trackingNumber: "TRK-1000", link: "https://courier.example/track?n=TRK-1000", status: "delivered", deliveredAt: at(60), last: { status: "delivered", at: at(60), location: null } }]);
    // No recipient name, courier notes, warehouse places or money other than the price paid.
    expect(JSON.stringify(c)).not.toMatch(/receivedBy|K\. Perera|not at home|Colombo hub|costCents|smartCents|attempts/);
  });

  it("the seller sees the parcel's tracking on their order page", async () => {
    const d = await svc.sellerOrder(db, sellerB, o.id);
    expect(d.groups[0].shipment).toMatchObject({ trackingNumber: "TRK-1000", status: "delivered", courier: "City Courier (test)" });
  });
});

describe("courier CSV reports", () => {
  let a: Awaited<ReturnType<typeof sentOrder>>, b: Awaited<ReturnType<typeof sentOrder>>;
  beforeAll(async () => { a = await sentOrder("CSV-0001"); b = await sentOrder("CSV-0002"); });
  const t = (min: number) => at(min).toISOString();

  it("staff only", async () => {
    for (const who of [ownerA, sellerB]) await expect(ship.importTrackingCsv(db, who, manualCourier, "tracking_number,status,occurred_at\n", ctx)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("checks every row first: one bad row and nothing is imported", async () => {
    const pending = await readyOrder();
    const booked = await ship.bookShipment(db, ownerA, pending.g.id, { providerId: manualCourier, trackingNumber: "CSV-BOOKED" }, ctx);
    const csv = [
      "Tracking Number,Status,Occurred At,Location",
      `CSV-0001,In Transit,${t(10)},Hub`,
      `NOPE-404,delivered,${t(11)},`,
      `CSV-0002,lost in space,${t(12)},`,
      `CSV-0002,delivered,04/12/2026 10:00,`,
      `${booked.trackingNumber},in_transit,${t(13)},`,
    ].join("\n");
    const r = await ship.importTrackingCsv(db, supportA, manualCourier, csv, ctxAt(100));
    expect(r.errors.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    expect(r.errors[0].message).toMatch(/isn't a City Courier \(test\) parcel/);
    expect(r.applied).toBe(0);
    expect((await shipmentOf(a.g.id)).status).toBe("dispatched");
  });

  it("applies rows oldest first, in Sri Lankan time when no offset is given", async () => {
    const csv = [
      "tracking_number,status,occurred_at,location,received_by",
      `csv-0001,delivered,${t(40)},Kandy,Mother`,
      `CSV-0001,out for delivery,${t(30)},Kandy,`,
      `CSV-0002,in_transit,${t(20)},Colombo,`,
      // 2026-…: a local time without an offset is read as UTC+05:30
      `CSV-0002,failed,${new Date(+at(50) + 330 * 60_000).toISOString().slice(0, 16).replace("T", " ")},Galle,`,
    ].join("\r\n");
    const r = await ship.importTrackingCsv(db, supportA, manualCourier, csv, ctxAt(100));
    expect(r).toMatchObject({ rows: 4, applied: 4, duplicate: 0, errors: [] });
    expect(await shipmentOf(a.g.id)).toMatchObject({ status: "delivered", receivedBy: "Mother" });
    expect((await orderById(a.id)).status).toBe("delivered");
    expect(await shipmentOf(b.g.id)).toMatchObject({ status: "failed_attempt", attempts: 1 });
    const failed = (await db.select().from(courierEvents).where(and(eq(courierEvents.shipmentId, b.s.id), eq(courierEvents.status, "failed_attempt"))))[0];
    expect(failed.occurredAt.getTime()).toBe(at(50).getTime());
  });

  it("the same report again changes nothing; late and impossible rows are kept but don't move the parcel", async () => {
    const again = [
      "tracking_number,status,occurred_at,location,received_by",
      `CSV-0001,delivered,${t(40)},Kandy,Mother`, // exactly as before
      `CSV-0002,in_transit,${t(45)},,`, // older than the failed attempt at 50
      `CSV-0001,in_transit,${t(60)},,`, // after delivery
    ].join("\n");
    const r = await ship.importTrackingCsv(db, supportA, manualCourier, again, ctxAt(100));
    expect(r).toMatchObject({ applied: 0, duplicate: 1, late: 1, refused: 1 });
    expect((await shipmentOf(b.g.id)).status).toBe("failed_attempt");
    const kept = await db.select().from(courierEvents).where(and(eq(courierEvents.shipmentId, b.s.id), eq(courierEvents.applied, false)));
    expect(kept).toHaveLength(1);
    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.action, "shipment.csv_import")).orderBy(sql`${auditLogs.createdAt} desc`).limit(1);
    expect(log.metadata).toMatchObject({ rows: 3, duplicate: 1 });
  });

  it("returning to the supplier shows on the order", async () => {
    await ship.importTrackingCsv(db, supportA, manualCourier, `tracking_number,status,occurred_at\nCSV-0002,RTS,${t(70)}`, ctxAt(100));
    expect((await orderById(b.id)).status).toBe("returning");
  });
});

describe("multi-supplier orders and the sandbox courier", () => {
  it("each parcel ships on its own; the order is delivered only when both are", async () => {
    const r = await svc.placeCheckout(db, { lines: [{ shop: null, variantId: watch.variantId, qty: 1 }, { shop: null, variantId: lamp.variantId, qty: 1 }], customer, idempotencyKey: key() }, SECRET, ctx);
    const id = r.orderIds[0];
    await expect(svc.confirmOrder(db, sellerB, id, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await svc.confirmOrder(db, supportA, id, ctx);
    const ga = await groupOf(id, orgA), gc = await groupOf(id, orgC);
    for (const [owner, g] of [[ownerA, ga], [ownerC, gc]] as const) {
      for (const s of ["start_picking", "pack", "ready"] as const) await svc.advanceGroup(db, owner, g.id, s, ctx);
      await ship.bookShipment(db, owner, g.id, { providerId: sandboxCourier }, ctx);
      await svc.advanceGroup(db, owner, g.id, "dispatch", ctx);
    }
    const sa = await shipmentOf(ga.id), sc = await shipmentOf(gc.id);
    await expect(ship.sandboxAdvance(db, ownerA, sa.id, ctx)).rejects.toBeInstanceOf(AccessDenied);
    for (const step of ["in_transit", "out_for_delivery", "delivered"]) expect(await ship.sandboxAdvance(db, supportA, sa.id, ctx)).toBe(step);
    await expect(ship.sandboxAdvance(db, supportA, sa.id, ctx)).rejects.toThrow(/nothing more/);
    expect((await orderById(id)).status).toBe("dispatched"); // the lamp hasn't moved yet
    await ship.sandboxAdvance(db, supportA, sc.id, ctx);
    expect((await orderById(id)).status).toBe("in_transit");
    await ship.sandboxAdvance(db, supportA, sc.id, ctx);
    await ship.sandboxAdvance(db, supportA, sc.id, ctx);
    expect(await orderById(id)).toMatchObject({ status: "delivered", paymentStatus: "cod_collected" });
  });

  it("the sandbox courier never simulates a real courier's parcels", async () => {
    const o = await sentOrder("REAL-0001");
    await expect(ship.sandboxAdvance(db, supportA, o.s.id, ctx)).rejects.toThrow(/nothing more/);
  });
});

describe("lists and manifests", () => {
  it("staff see shipments by tab; suppliers' sent tab keeps delivered parcels", async () => {
    await expect(ship.adminShipments(db, sellerB)).rejects.toBeInstanceOf(AccessDenied);
    await expect(ship.adminShipments(db, ownerA)).rejects.toBeInstanceOf(AccessDenied);
    const { counts, list } = await ship.adminShipments(db, supportA, { tab: "problems" });
    expect(counts.problems).toBeGreaterThanOrEqual(1);
    expect(list.every((x) => ["failed_attempt", "returning"].includes(x.s.status))).toBe(true);
    const q = await svc.supplierQueue(db, ownerA, orgA, "dispatched");
    expect(q.groups.some((x) => x.g.status === "delivered")).toBe(true);
    expect(q.counts.dispatched).toBe(q.groups.length);
  });

  it("a manifest lists parcels waiting for pickup; suppliers get only their own; spreadsheet formulas are neutralised", async () => {
    const r = await svc.createManualOrder(db, sellerB, shopB, { channel: "phone", customer: { ...customer, customerName: "=HYPERLINK(\"x\")" }, sellerNote: null, idempotencyKey: key(), lines: [{ variantId: watch.variantId, qty: 1, priceCents: LKR(4000) }] }, SECRET, ctx);
    await svc.confirmOrder(db, supportA, r.id, ctx); // reseller orders wait for Smarttime's approval
    const g = await groupOf(r.id, orgA);
    for (const s of ["start_picking", "pack"] as const) await svc.advanceGroup(db, ownerA, g.id, s, ctx);
    await ship.bookShipment(db, ownerA, g.id, { providerId: manualCourier, trackingNumber: "PICKUP-01" }, ctx);
    await expect(ship.manifestCsv(db, ownerC, manualCourier, orgA, ctx)).rejects.toBeInstanceOf(AccessDenied);
    await expect(ship.manifestCsv(db, ownerA, manualCourier, null, ctx)).rejects.toBeInstanceOf(AccessDenied);
    const m = await ship.manifestCsv(db, ownerA, manualCourier, orgA, ctx);
    expect(m.csv.startsWith("﻿waybill,order,parcel")).toBe(true);
    expect(m.csv).toContain("PICKUP-01");
    expect(m.csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(m.csv).toContain("4000.00");
    expect((await ship.manifestCsv(db, ownerC, manualCourier, orgC, ctx)).csv).not.toContain("PICKUP-01");
    expect((await ship.manifestCsv(db, supportA, manualCourier, null, ctx)).count).toBeGreaterThanOrEqual(1);
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, "shipment.manifest_exported"));
    expect(logs.length).toBeGreaterThanOrEqual(3);
  });
});

describe("supplier dashboard", () => {
  it("counts what was delivered as sold, at the supplier's price, and the rest as on the way", async () => {
    const { supplierDashboard, SOLD, IN_PROGRESS } = await import("@/server/supplier/dashboard");
    const d = await supplierDashboard(db, orgA);
    const rows = await db.execute(sql`
      select o.status, sum(i.qty)::int as units, sum(i.qty * i.unit_cost_cents)::bigint as cents
      from order_items i join fulfilment_groups g on g.id = i.group_id join orders o on o.id = i.order_id
      where g.organization_id = ${orgA} group by o.status`);
    const sum = (sts: readonly string[], k: "units" | "cents") => (rows.rows as { status: string; units: number; cents: string }[])
      .filter((r) => sts.includes(r.status)).reduce((s, r) => s + Number(r[k]), 0);
    expect(d.totals.soldUnits).toBeGreaterThan(0); // the delivered order above
    expect(d.totals).toEqual({ soldUnits: sum(SOLD, "units"), soldCents: sum(SOLD, "cents"), goingUnits: sum(IN_PROGRESS, "units"), goingCents: sum(IN_PROGRESS, "cents") });
    expect(d.rows.every((r) => r.lastAt instanceof Date)).toBe(true);
    expect((await supplierDashboard(db, orgC)).rows.every((r) => r.productId !== watch.id)).toBe(true); // only its own products
  });
});
