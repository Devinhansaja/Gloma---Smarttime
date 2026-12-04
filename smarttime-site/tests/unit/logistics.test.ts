import { describe, expect, it } from "vitest";
import { normalizeTracking, parseEventTime, parseTrackingStatus, trackingLink, trackingMove, validTracking } from "@/server/logistics/shipping";
import { adapterFor, BookingError } from "@/server/logistics/couriers";
import { aggregate, anyDispatched, customerStep } from "@/server/orders/machine";
import { parseCsv, toCsv } from "@/server/lib/csv";

describe("shipment moves", () => {
  it("accepts forward updates, even skipping steps", () => {
    expect(trackingMove("dispatched", "delivered")).toBe("move");
    expect(trackingMove("in_transit", "out_for_delivery")).toBe("move");
    expect(trackingMove("failed_attempt", "out_for_delivery")).toBe("move");
    expect(trackingMove("out_for_delivery", "returning")).toBe("move");
  });
  it("a repeat scan is allowed but changes nothing; closed shipments take nothing", () => {
    expect(trackingMove("in_transit", "in_transit")).toBe("same");
    expect(trackingMove("delivered", "delivered")).toBe("refused");
    expect(trackingMove("delivered", "in_transit")).toBe("refused");
    expect(trackingMove("returning", "delivered")).toBe("refused");
    expect(trackingMove("booked", "in_transit")).toBe("refused");
    expect(trackingMove("cancelled", "in_transit")).toBe("refused");
  });
});

describe("courier report parsing", () => {
  it("knows the usual words for each status and nothing else", () => {
    expect(parseTrackingStatus("In Transit")).toBe("in_transit");
    expect(parseTrackingStatus("out-for-delivery")).toBe("out_for_delivery");
    expect(parseTrackingStatus("UNDELIVERED")).toBe("failed_attempt");
    expect(parseTrackingStatus("RTS")).toBe("returning");
    expect(parseTrackingStatus("lost")).toBeNull();
    expect(parseTrackingStatus("dispatched")).toBeNull(); // handover is recorded by Smarttime, not imported
  });

  it("reads times with an offset, or as Sri Lankan time; refuses anything ambiguous", () => {
    expect(parseEventTime("2026-12-04T08:30:00Z")?.toISOString()).toBe("2026-12-04T08:30:00.000Z");
    expect(parseEventTime("2026-12-04 14:00")?.toISOString()).toBe("2026-12-04T08:30:00.000Z");
    expect(parseEventTime("2026-12-04T14:00:30")?.toISOString()).toBe("2026-12-04T08:30:30.000Z");
    expect(parseEventTime("04/12/2026 14:00")).toBeNull();
    expect(parseEventTime("2026-02-30 10:00")).toBeNull();
    expect(parseEventTime("2026-12-04 24:10")).toBeNull();
    expect(parseEventTime("yesterday")).toBeNull();
  });

  it("tidies waybill numbers and builds the courier's tracking link", () => {
    expect(normalizeTracking(" ab 12-34 ")).toBe("AB12-34");
    expect(validTracking("AB12-34")).toBe(true);
    expect(validTracking("A1")).toBe(false);
    expect(validTracking("-ABCD")).toBe(false);
    expect(trackingLink("https://c.example/t?n={tracking}", "AB 1")).toBe("https://c.example/t?n=AB%201");
    expect(trackingLink(null, "AB1")).toBeNull();
  });
});

describe("courier adapters", () => {
  const input = { reference: "ST-ABCD2345", parcel: 2, codCents: 400000, district: "Kandy" };
  it("manual: the courier's number, or Smarttime's own", () => {
    expect(adapterFor("manual").book({ ...input, trackingNumber: "cd 999 001" }).trackingNumber).toBe("CD999001");
    expect(adapterFor("manual").book(input).trackingNumber).toBe("ST-ABCD2345-2");
    expect(() => adapterFor("manual").book({ ...input, trackingNumber: "x" })).toThrow(BookingError);
  });
  it("sandbox: a made-up SBX number and simulated steps that end at delivered", () => {
    expect(adapterFor("sandbox").book(input).trackingNumber).toMatch(/^SBX\d{10}$/);
    const next = adapterFor("sandbox").simulateNext!;
    expect([next("dispatched"), next("in_transit"), next("out_for_delivery"), next("delivered")]).toEqual(["in_transit", "out_for_delivery", "delivered", null]);
  });
});

describe("order status with deliveries", () => {
  it("follows the least advanced parcel through delivery", () => {
    expect(aggregate(["in_transit", "delivered"])).toBe("in_transit");
    expect(aggregate(["delivered", "delivered"])).toBe("delivered");
    expect(aggregate(["out_for_delivery", "cancelled"])).toBe("out_for_delivery");
    expect(aggregate(["ready_for_dispatch", "delivered"])).toBe("ready_for_dispatch");
  });
  it("a failed delivery or a parcel coming back shows on the whole order", () => {
    expect(aggregate(["delivered", "delivery_failed"])).toBe("delivery_failed");
    expect(aggregate(["delivery_failed", "returning"])).toBe("returning");
  });
  it("nothing can be cancelled once any parcel has left", () => {
    for (const s of ["in_transit", "delivered", "delivery_failed", "returning"] as const) expect(anyDispatched(["packed", s])).toBe(true);
  });
  it("customers see a failed delivery as still on the way", () => {
    expect(customerStep("delivery_failed")).toBe(2);
    expect(customerStep("out_for_delivery")).toBe(2);
  });
});

describe("CSV writing", () => {
  it("quotes what needs quoting and reads back the same", () => {
    const rows = [["a", "b,c", 'say "hi"', "line\nbreak", null, 12]];
    const csv = toCsv(rows);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(parseCsv(csv)).toEqual([["a", "b,c", 'say "hi"', "line\nbreak", "", "12"]]);
  });
  it("never lets a cell run as a spreadsheet formula", () => {
    const csv = toCsv([["=1+1", "+94", "-5", "@SUM(A1)", "ok"]]);
    expect(parseCsv(csv)[0]).toEqual(["'=1+1", "'+94", "'-5", "'@SUM(A1)", "ok"]);
    expect(toCsv([[-5]])).toBe("﻿-5\r\n"); // real numbers stay numbers
  });
});
