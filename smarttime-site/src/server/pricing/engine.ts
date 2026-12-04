/**
 * Smart Price engine. Pure functions on integer cents; no database, no floating point on money.
 *
 *   Smart Price (seller acquisition price) = supplier price + Smarttime margin
 *   Seller gross margin                    = seller selling price − Smart Price
 *   Estimated seller earnings              = gross margin − deductions the seller bears (delivery, processing, …)
 *
 * The margin is charged once, inside the Smart Price; later phases must not add it again.
 */

export type FeeRule = {
  id: string;
  scope: "global" | "category" | "supplier";
  categoryId: string | null;
  organizationId: string | null;
  feeType: "fixed" | "percent";
  fixedCents: number | null;
  percentBp: number | null; // 1% = 100
  minFeeCents: number | null;
  maxFeeCents: number | null;
};

const assertCents = (n: number, what: string) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`${what} must be a whole, non-negative number of cents`);
};

/** a × b / c rounded half up, exact for the sizes used here (cents × basis points stays far below 2^53). */
const mulDivRound = (a: number, b: number, c: number) => Math.floor((a * b + Math.floor(c / 2)) / c);

/**
 * The rule that applies to a product: supplier rule, else the rule of its category or the nearest parent
 * category that has one, else the global rule. `categoryPath` is the product's category followed by its parents.
 * Returns null when Smarttime has not set any rule: the product then has no Smart Price and cannot be sold.
 */
export function resolveRule(rules: FeeRule[], organizationId: string, categoryPath: string[]): FeeRule | null {
  const supplier = rules.find((r) => r.scope === "supplier" && r.organizationId === organizationId);
  if (supplier) return supplier;
  for (const c of categoryPath) {
    const hit = rules.find((r) => r.scope === "category" && r.categoryId === c);
    if (hit) return hit;
  }
  return rules.find((r) => r.scope === "global") ?? null;
}

/** Smarttime's margin on one unit with the given supplier price. */
export function platformFee(supplierCents: number, rule: FeeRule): number {
  assertCents(supplierCents, "Supplier price");
  if (rule.feeType === "fixed") return rule.fixedCents ?? 0;
  let fee = mulDivRound(supplierCents, rule.percentBp ?? 0, 10_000);
  if (rule.minFeeCents !== null && fee < rule.minFeeCents) fee = rule.minFeeCents;
  if (rule.maxFeeCents !== null && fee > rule.maxFeeCents) fee = rule.maxFeeCents;
  return fee;
}

export const smartPrice = (supplierCents: number, rule: FeeRule) => supplierCents + platformFee(supplierCents, rule);

/** Lowest price a seller may set: the Smart Price, or the supplier's minimum if that is higher. */
export function lowestSellingPrice(smart: number, supplierMinCents: number | null) {
  return Math.max(smart, supplierMinCents ?? 0);
}

/** Highest price accepted anywhere (a sanity limit against typing errors, not a business rule): Rs 10,000,000. */
export const PRICE_CEILING_CENTS = 1_000_000_000;

export type PriceCheck = { ok: true } | { ok: false; reason: "below_minimum" | "above_ceiling" | "invalid"; minimum: number };

export function checkSellingPrice(priceCents: number, smart: number, supplierMinCents: number | null): PriceCheck {
  const minimum = lowestSellingPrice(smart, supplierMinCents);
  if (!Number.isSafeInteger(priceCents) || priceCents <= 0) return { ok: false, reason: "invalid", minimum };
  if (priceCents < minimum) return { ok: false, reason: "below_minimum", minimum };
  if (priceCents > PRICE_CEILING_CENTS) return { ok: false, reason: "above_ceiling", minimum };
  return { ok: true };
}

export type SellerBreakdown = {
  sellingCents: number;
  smartCents: number;
  grossMarginCents: number; // selling − Smart Price
  deductionsCents: number; // delivery, processing and other charges the seller bears
  estimatedEarningsCents: number; // before advertising and taxes; can be negative
};

/**
 * What the seller keeps on one sale. Deductions are passed in explicitly; delivery and processing charges are
 * configured in later phases (logistics and finance), so callers today pass none and label the figure "before
 * delivery and fees".
 */
export function sellerBreakdown(sellingCents: number, smartCents: number, deductions: Record<string, number> = {}): SellerBreakdown {
  assertCents(sellingCents, "Selling price");
  assertCents(smartCents, "Company price");
  let deductionsCents = 0;
  for (const [k, v] of Object.entries(deductions)) { assertCents(v, k); deductionsCents += v; }
  const grossMarginCents = sellingCents - smartCents;
  return { sellingCents, smartCents, grossMarginCents, deductionsCents, estimatedEarningsCents: grossMarginCents - deductionsCents };
}

/** Margin as a whole percentage of the selling price (for display only). */
export const marginPercent = (sellingCents: number, smartCents: number) =>
  sellingCents > 0 ? Math.round(((sellingCents - smartCents) * 100) / sellingCents) : 0;

/** "12.5" or "12.5%" → 1250 basis points. Up to two decimals, 0–100; null when not valid. */
export function parsePercent(raw: string): number | null {
  const m = /^\s*(\d{1,3})(?:\.(\d{1,2}))?\s*%?\s*$/.exec(raw);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}

/** 1250 → "12.5%" */
export const formatPercent = (bp: number) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
