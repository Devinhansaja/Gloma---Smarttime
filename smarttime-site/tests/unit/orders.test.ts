import { describe, expect, it } from "vitest";
import { aggregate, anyDispatched, canOrder, customerStep, nextGroupAction, GROUP_STEP } from "@/server/orders/machine";
import { orderFigures } from "@/server/orders/figures";
import { customerSchema, manualSchema, normalizePhone } from "@/server/orders/validation";

describe("order state machine", () => {
  it("allows confirm only before stock is reserved, and again after running out", () => {
    expect(canOrder("confirm", "pending_confirmation")).toBe(true);
    expect(canOrder("confirm", "out_of_stock")).toBe(true);
    expect(canOrder("confirm", "stock_reserved")).toBe(false);
    expect(canOrder("confirm", "cancelled")).toBe(false);
  });

  it("never cancels after dispatch, or twice", () => {
    expect(canOrder("cancel", "ready_for_dispatch")).toBe(true);
    expect(canOrder("cancel", "on_hold")).toBe(true);
    expect(canOrder("cancel", "dispatched")).toBe(false);
    expect(canOrder("cancel", "cancelled")).toBe(false);
  });

  it("holds and resumes only from the right places", () => {
    expect(canOrder("hold", "processing")).toBe(true);
    expect(canOrder("hold", "on_hold")).toBe(false);
    expect(canOrder("hold", "dispatched")).toBe(false);
    expect(canOrder("resume", "on_hold")).toBe(true);
    expect(canOrder("resume", "processing")).toBe(false);
  });

  it("moves a parcel one step at a time and stops at dispatched", () => {
    expect(nextGroupAction("pending")).toBeNull();
    expect(nextGroupAction("stock_reserved")).toBe("start_picking");
    expect(nextGroupAction("processing")).toBe("pack");
    expect(nextGroupAction("packed")).toBe("ready");
    expect(nextGroupAction("ready_for_dispatch")).toBe("dispatch");
    expect(nextGroupAction("dispatched")).toBeNull();
    expect(nextGroupAction("cancelled")).toBeNull();
    for (const step of Object.values(GROUP_STEP)) expect(step.from).not.toBe(step.to);
  });

  it("takes the order status from the least advanced parcel", () => {
    expect(aggregate(["stock_reserved"])).toBe("stock_reserved");
    expect(aggregate(["stock_reserved", "packed"])).toBe("processing");
    expect(aggregate(["packed", "ready_for_dispatch"])).toBe("packed");
    expect(aggregate(["dispatched", "ready_for_dispatch"])).toBe("ready_for_dispatch");
    expect(aggregate(["dispatched", "dispatched"])).toBe("dispatched");
    expect(aggregate(["dispatched", "cancelled"])).toBe("dispatched");
    expect(aggregate(["cancelled"])).toBe("cancelled");
    expect(aggregate(["pending", "pending"])).toBe("pending_confirmation");
  });

  it("knows when any parcel has left", () => {
    expect(anyDispatched(["packed", "dispatched"])).toBe(true);
    expect(anyDispatched(["packed", "ready_for_dispatch"])).toBe(false);
  });

  it("maps statuses to the customer's four steps", () => {
    expect(customerStep("pending_confirmation")).toBe(0);
    expect(customerStep("packed")).toBe(1);
    expect(customerStep("dispatched")).toBe(2);
    expect(customerStep("delivered")).toBe(3);
  });
});

describe("order figures", () => {
  it("matches the brief's worked example for a seller order", () => {
    // Customer pays 4000; supplier 2000; Smarttime margin 200; courier 350; no delivery charge.
    const f = orderFigures([{ qty: 1, priceCents: 400000, costCents: 200000, smartCents: 220000 }], { seller: true, parcels: 1, deliveryCostCents: 35000, deliveryChargeCents: 0 });
    expect(f).toEqual({
      salesCents: 400000, supplierCostCents: 200000, platformMarginCents: 20000, retailMarginCents: 0,
      deliveryCostCents: 35000, deliveryChargeCents: 0, sellerGrossCents: 180000, sellerEstimatedCents: 145000,
    });
    expect(f.supplierCostCents + f.platformMarginCents + f.retailMarginCents + f.sellerGrossCents).toBe(f.salesCents);
  });

  it("charges Smarttime's margin once per unit, and delivery once per parcel", () => {
    const f = orderFigures([
      { qty: 2, priceCents: 300000, costCents: 150000, smartCents: 165000 },
      { qty: 1, priceCents: 100000, costCents: 50000, smartCents: 60000 },
    ], { seller: true, parcels: 2, deliveryCostCents: 35000, deliveryChargeCents: 20000 });
    expect(f.platformMarginCents).toBe(2 * 15000 + 10000);
    expect(f.deliveryCostCents).toBe(70000);
    expect(f.sellerGrossCents).toBe(700000 - 350000 - 40000);
    expect(f.sellerEstimatedCents).toBe(f.sellerGrossCents - 70000 + 20000);
  });

  it("gives Smarttime the retail margin when there is no seller", () => {
    const f = orderFigures([{ qty: 1, priceCents: 250000, costCents: 200000, smartCents: 220000 }], { seller: false, parcels: 1, deliveryCostCents: 35000, deliveryChargeCents: 0 });
    expect(f.retailMarginCents).toBe(30000);
    expect(f.sellerGrossCents).toBe(0);
    expect(f.sellerEstimatedCents).toBe(0);
  });

  it("refuses prices below the Smart Price, fractions and bad quantities", () => {
    const o = { seller: true, parcels: 1, deliveryCostCents: 0, deliveryChargeCents: 0 };
    expect(() => orderFigures([{ qty: 1, priceCents: 100, costCents: 100, smartCents: 120 }], o)).toThrow(RangeError);
    expect(() => orderFigures([{ qty: 1, priceCents: 200.5, costCents: 100, smartCents: 120 }], o)).toThrow(RangeError);
    expect(() => orderFigures([{ qty: 0, priceCents: 200, costCents: 100, smartCents: 120 }], o)).toThrow(RangeError);
    expect(() => orderFigures([{ qty: 1, priceCents: 200, costCents: 100, smartCents: 120 }], { ...o, deliveryCostCents: -1 })).toThrow(RangeError);
  });
});

describe("order input", () => {
  const ok = { customerName: "Test Customer", customerPhone: "077 123 4567", address: "12 Test Road", city: "Kandy", district: "Kandy" };

  it("normalises Sri Lankan numbers", () => {
    expect(normalizePhone("+94 77 123 4567")).toBe("0771234567");
    expect(normalizePhone("94771234567")).toBe("0771234567");
    expect(normalizePhone("(077) 123-4567")).toBe("0771234567");
  });

  it("accepts a complete address and trims optional fields to null", () => {
    const r = customerSchema.safeParse({ ...ok, customerPhone2: " ", postalCode: "", deliveryInstructions: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.customerPhone).toBe("0771234567");
      expect(r.data.customerPhone2).toBeNull();
      expect(r.data.postalCode).toBeNull();
      expect(r.data.deliveryInstructions).toBeNull();
    }
  });

  it("rejects landlines as the main number, unknown districts and bad postal codes", () => {
    expect(customerSchema.safeParse({ ...ok, customerPhone: "0112345678" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...ok, district: "Atlantis" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...ok, postalCode: "123" }).success).toBe(false);
    expect(customerSchema.safeParse({ ...ok, customerPhone2: "0112345678" }).success).toBe(true);
  });

  it("limits manual orders to the seller channels and needs a key", () => {
    const base = { ...ok, channel: "whatsapp", idempotencyKey: "abcdefghijklmnop1234" };
    expect(manualSchema.safeParse(base).success).toBe(true);
    expect(manualSchema.safeParse({ ...base, channel: "marketplace" }).success).toBe(false);
    expect(manualSchema.safeParse({ ...base, idempotencyKey: "short" }).success).toBe(false);
  });
});
