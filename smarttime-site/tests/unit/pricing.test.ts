import { describe, expect, it } from "vitest";
import {
  checkSellingPrice, lowestSellingPrice, marginPercent, parsePercent, formatPercent, platformFee, resolveRule, sellerBreakdown, smartPrice, type FeeRule,
} from "@/server/pricing/engine";
import { splitDescription, shortNo } from "@/server/marketplace/views";
import { productSlug } from "@/server/catalog/service";

const rule = (p: Partial<FeeRule>): FeeRule => ({
  id: "r", scope: "global", categoryId: null, organizationId: null, feeType: "fixed", fixedCents: 0, percentBp: null, minFeeCents: null, maxFeeCents: null, ...p,
});
const LKR = (n: number) => n * 100;

describe("Smart Price engine (integer cents)", () => {
  it("reproduces the brief's worked example", () => {
    const fixed200 = rule({ fixedCents: LKR(200) });
    const smart = smartPrice(LKR(1800), fixed200);
    expect(smart).toBe(LKR(2000));
    const b = sellerBreakdown(LKR(3500), smart, { delivery: LKR(350), processing: LKR(100) });
    expect(b.grossMarginCents).toBe(LKR(1500));
    expect(b.deductionsCents).toBe(LKR(450));
    expect(b.estimatedEarningsCents).toBe(LKR(1050));
  });

  it("reproduces the acceptance scenario (supplier 2,000 + margin 200 = 2,200; sold at 4,000, delivery 350)", () => {
    const smart = smartPrice(LKR(2000), rule({ fixedCents: LKR(200) }));
    expect(smart).toBe(LKR(2200));
    expect(sellerBreakdown(LKR(4000), smart, { delivery: LKR(350) }).estimatedEarningsCents).toBe(LKR(1450));
  });

  it("charges the margin once, inside the Smart Price", () => {
    const r = rule({ fixedCents: LKR(200) });
    const b = sellerBreakdown(LKR(2500), smartPrice(LKR(1800), r));
    expect(b.sellingCents - b.grossMarginCents).toBe(LKR(2000)); // what the seller pays: supplier + one margin
  });

  it("percentage margins round half up to the cent and respect limits", () => {
    expect(platformFee(12345, rule({ feeType: "percent", fixedCents: null, percentBp: 1000 }))).toBe(1235); // 1234.5 → 1235
    expect(platformFee(12344, rule({ feeType: "percent", fixedCents: null, percentBp: 1000 }))).toBe(1234);
    const capped = rule({ feeType: "percent", fixedCents: null, percentBp: 1000, minFeeCents: LKR(100), maxFeeCents: LKR(500) });
    expect(platformFee(LKR(500), capped)).toBe(LKR(100)); // 10% = 50 → at least 100
    expect(platformFee(LKR(20000), capped)).toBe(LKR(500)); // 10% = 2000 → at most 500
    expect(platformFee(LKR(3000), capped)).toBe(LKR(300));
  });

  it("is exact for large amounts (no floating point drift)", () => {
    const r = rule({ feeType: "percent", fixedCents: null, percentBp: 333 });
    expect(platformFee(999_999_999, r)).toBe(33_300_000); // 3.33% of Rs 9,999,999.99 = 33,299,999.97 → 33,300,000 (half up)
    expect(Number.isInteger(smartPrice(999_999_999, r))).toBe(true);
  });

  it("refuses fractional or negative cents", () => {
    expect(() => platformFee(10.5, rule({}))).toThrow(RangeError);
    expect(() => sellerBreakdown(-1, 0)).toThrow(RangeError);
  });

  it("picks the most specific rule: supplier, then category (nearest parent), then global", () => {
    const rules = [
      rule({ id: "g", scope: "global", fixedCents: 1 }),
      rule({ id: "parent", scope: "category", categoryId: "kitchen", fixedCents: 2 }),
      rule({ id: "s", scope: "supplier", organizationId: "orgA", fixedCents: 3 }),
    ];
    expect(resolveRule(rules, "orgA", ["kettles", "kitchen"])?.id).toBe("s");
    expect(resolveRule(rules, "orgB", ["kettles", "kitchen"])?.id).toBe("parent");
    expect(resolveRule(rules, "orgB", ["fashion"])?.id).toBe("g");
    expect(resolveRule([], "orgB", ["fashion"])).toBeNull();
  });

  it("checks seller prices against the Smart Price and the supplier minimum", () => {
    expect(lowestSellingPrice(LKR(2000), null)).toBe(LKR(2000));
    expect(lowestSellingPrice(LKR(2000), LKR(2500))).toBe(LKR(2500));
    expect(checkSellingPrice(LKR(1999), LKR(2000), null)).toMatchObject({ ok: false, reason: "below_minimum", minimum: LKR(2000) });
    expect(checkSellingPrice(LKR(2400), LKR(2000), LKR(2500))).toMatchObject({ ok: false, reason: "below_minimum", minimum: LKR(2500) });
    expect(checkSellingPrice(LKR(2000), LKR(2000), null)).toEqual({ ok: true });
    expect(checkSellingPrice(0, LKR(2000), null)).toMatchObject({ ok: false, reason: "invalid" });
    expect(checkSellingPrice(LKR(20_000_000), LKR(2000), null)).toMatchObject({ ok: false, reason: "above_ceiling" });
    expect(marginPercent(LKR(3500), LKR(2000))).toBe(43);
  });

  it("parses and formats percentages", () => {
    expect(parsePercent("10")).toBe(1000);
    expect(parsePercent("12.5")).toBe(1250);
    expect(parsePercent("12.55%")).toBe(1255);
    expect(parsePercent("0")).toBe(0);
    for (const bad of ["101", "12.555", "-1", "abc", ""]) expect(parsePercent(bad)).toBeNull();
    expect(formatPercent(1250)).toBe("12.5%");
    expect(formatPercent(1000)).toBe("10%");
    expect(formatPercent(0)).toBe("0%");
  });
});

describe("store helpers", () => {
  it("splits a description into a summary and details", () => {
    expect(splitDescription("A kettle.\n\n- 1.7 litres\n• Auto shut-off\n3) Cordless")).toEqual({ blurb: "A kettle.", details: ["1.7 litres", "Auto shut-off", "Cordless"] });
    expect(splitDescription("")).toEqual({ blurb: "", details: [] });
  });

  it("makes stable public slugs", () => {
    expect(productSlug("Wireless Earbuds — Pro (2026)!", "3f9a2c1e-0000-0000-0000-000000000000")).toBe("wireless-earbuds-pro-2026-3f9a2c1e");
    expect(productSlug("ශ්‍රී", "abcdef12-0000-0000-0000-000000000000")).toBe("product-abcdef12");
    expect(shortNo("3f9a2c1e-0000-0000-0000-000000000000")).toBe("3F9A2C");
  });
});
