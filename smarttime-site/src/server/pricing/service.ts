/**
 * Pricing rules in the database, and the Smart Price for any product variant.
 * Rules change prospectively: setting a rule ends the active one for the same target and starts a new one.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/open";
import { categories, organizations, pricingRules } from "../db/schema";
import { audit, type Ctx } from "../auth/service";
import { BusinessError, need, type Actor } from "../auth/actor";
import { resolveRule, smartPrice, type FeeRule } from "./engine";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type RuleInput = {
  scope: "global" | "category" | "supplier";
  categoryId?: string | null;
  organizationId?: string | null;
  feeType: "fixed" | "percent";
  fixedCents?: number | null;
  percentBp?: number | null;
  minFeeCents?: number | null;
  maxFeeCents?: number | null;
  note?: string | null;
};

const toRule = (r: typeof pricingRules.$inferSelect): FeeRule => ({
  id: r.id, scope: r.scope, categoryId: r.categoryId, organizationId: r.organizationId, feeType: r.feeType,
  fixedCents: r.fixedCents, percentBp: r.percentBp, minFeeCents: r.minFeeCents, maxFeeCents: r.maxFeeCents,
});

export async function activeRules(db: Db | Tx): Promise<FeeRule[]> {
  return (await db.select().from(pricingRules).where(isNull(pricingRules.endedAt))).map(toRule);
}

/**
 * Everything needed to price many products at once: the active rules and the category tree.
 * `smartFor` returns null when no rule applies (Smarttime has not priced it yet).
 */
export async function pricer(db: Db | Tx) {
  const [rules, cats] = await Promise.all([activeRules(db), db.select({ id: categories.id, parentId: categories.parentId }).from(categories)]);
  const parent = new Map(cats.map((c) => [c.id, c.parentId]));
  const pathOf = (id: string | null) => {
    const out: string[] = [];
    for (let c = id; c && !out.includes(c) && out.length < 10; c = parent.get(c) ?? null) out.push(c);
    return out;
  };
  return {
    rules,
    ruleFor: (organizationId: string, categoryId: string | null) => resolveRule(rules, organizationId, pathOf(categoryId)),
    smartFor(organizationId: string, categoryId: string | null, costCents: number): number | null {
      const rule = resolveRule(rules, organizationId, pathOf(categoryId));
      return rule ? smartPrice(costCents, rule) : null;
    },
  };
}
export type Pricer = Awaited<ReturnType<typeof pricer>>;

function validate(input: RuleInput) {
  if (input.scope === "category" && !input.categoryId) throw new BusinessError("Choose a category.", "invalid", "categoryId");
  if (input.scope === "supplier" && !input.organizationId) throw new BusinessError("Choose a supplier.", "invalid", "organizationId");
  if (input.feeType === "fixed") {
    if (input.fixedCents == null || input.fixedCents < 0) throw new BusinessError("Enter the margin in rupees (0 or more).", "invalid", "amount");
  } else {
    if (input.percentBp == null || input.percentBp < 0 || input.percentBp > 10_000) throw new BusinessError("Enter a percentage from 0 to 100.", "invalid", "amount");
    if (input.minFeeCents != null && input.maxFeeCents != null && input.minFeeCents > input.maxFeeCents) throw new BusinessError("The lowest margin is above the highest.", "invalid", "minFee");
  }
}

/** Starts a rule for a target, ending the one that was active (in one transaction). */
export async function setRule(db: Db, actor: Actor, input: RuleInput, ctx: Ctx) {
  need(actor, "pricing.manage");
  validate(input);
  const now = ctx.now ?? new Date();
  const target = {
    categoryId: input.scope === "category" ? input.categoryId! : null,
    organizationId: input.scope === "supplier" ? input.organizationId! : null,
  };
  const fixed = input.feeType === "fixed";
  const row = await db.transaction(async (tx) => {
    const cond = and(
      eq(pricingRules.scope, input.scope), isNull(pricingRules.endedAt),
      target.categoryId ? eq(pricingRules.categoryId, target.categoryId) : isNull(pricingRules.categoryId),
      target.organizationId ? eq(pricingRules.organizationId, target.organizationId) : isNull(pricingRules.organizationId),
    );
    const ended = await tx.update(pricingRules).set({ endedAt: now, endedBy: actor.userId }).where(cond).returning({ id: pricingRules.id });
    const [r] = await tx.insert(pricingRules).values({
      scope: input.scope, ...target, feeType: input.feeType,
      fixedCents: fixed ? input.fixedCents! : null,
      percentBp: fixed ? null : input.percentBp!,
      minFeeCents: fixed ? null : input.minFeeCents ?? null,
      maxFeeCents: fixed ? null : input.maxFeeCents ?? null,
      note: input.note?.trim() || null, startsAt: now, createdBy: actor.userId,
    }).returning();
    return { rule: r, replaced: ended[0]?.id ?? null };
  });
  await audit(db, ctx, "pricing.rule_set", {
    actor: actor.userId, targetType: "pricing_rule", targetId: row.rule.id,
    metadata: { scope: input.scope, ...target, feeType: input.feeType, fixedCents: row.rule.fixedCents, percentBp: row.rule.percentBp, minFeeCents: row.rule.minFeeCents, maxFeeCents: row.rule.maxFeeCents, replaced: row.replaced },
  });
  return row.rule;
}

/** Ends a rule without a replacement. Products it priced fall back to the next rule, or lose their Smart Price. */
export async function endRule(db: Db, actor: Actor, ruleId: string, ctx: Ctx) {
  need(actor, "pricing.manage");
  const [r] = await db.update(pricingRules).set({ endedAt: ctx.now ?? new Date(), endedBy: actor.userId })
    .where(and(eq(pricingRules.id, ruleId), isNull(pricingRules.endedAt))).returning({ id: pricingRules.id });
  if (!r) throw new BusinessError("That rule has already ended. Reload the page.", "state");
  await audit(db, ctx, "pricing.rule_ended", { actor: actor.userId, targetType: "pricing_rule", targetId: ruleId });
}

export async function listRules(db: Db, actor: Actor, opts: { ended?: boolean } = {}) {
  need(actor, "pricing.manage");
  const rows = await db.select({ r: pricingRules, category: categories.name, supplier: organizations.name })
    .from(pricingRules)
    .leftJoin(categories, eq(categories.id, pricingRules.categoryId))
    .leftJoin(organizations, eq(organizations.id, pricingRules.organizationId))
    .where(opts.ended ? undefined : isNull(pricingRules.endedAt))
    .orderBy(desc(pricingRules.startsAt)).limit(200);
  return rows.map((x) => ({ ...x.r, categoryName: x.category, supplierName: x.supplier }));
}
