/**
 * Platform administration: accounts and seller shops. Every function checks the actor's permission itself.
 */
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { auditLogs, shops, userRoles, users } from "../db/schema";
import { audit, invalidateAllSessions, queueEmail, setUserStatus, type Ctx } from "../auth/service";
import { BusinessError, need, type Actor } from "../auth/actor";
import { activateUsers } from "./accounts";

/** Escapes LIKE wildcards in user input. */
const like = (s: string) => s.replace(/[%_\\]/g, (c) => "\\" + c);
const isSuper = (a: Actor) => a.grants.some((g) => g.role === "super_admin");

export async function listUsers(db: Db, actor: Actor, search = "") {
  need(actor, "users.read");
  const q = search.trim();
  const rows = await db.select({
    id: users.id, email: users.email, fullName: users.fullName, status: users.status, mfa: users.mfaEnabledAt, lastLoginAt: users.lastLoginAt, createdAt: users.createdAt,
    roles: sql<string[]>`coalesce((select array_agg(distinct ur.role) from ${userRoles} ur where ur.user_id = ${users.id}), '{}')`,
  }).from(users)
    .where(q ? or(ilike(users.email, `%${like(q)}%`), ilike(users.fullName, `%${like(q)}%`)) : undefined)
    .orderBy(desc(users.createdAt)).limit(200);
  return rows;
}

async function guardTarget(db: Db, actor: Actor, userId: string) {
  if (userId === actor.userId) throw new BusinessError("You can't change your own account here.", "self");
  const roles = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
  if (roles.some((r) => r.role === "super_admin") && !isSuper(actor)) throw new BusinessError("Only a Super Admin can change another Super Admin.", "forbidden");
}

export async function changeUserStatus(db: Db, actor: Actor, userId: string, status: "active" | "suspended" | "disabled", reason: string | null, ctx: Ctx) {
  need(actor, "users.manage");
  await guardTarget(db, actor, userId);
  if (status !== "active" && !reason?.trim()) throw new BusinessError("Give a reason; it is kept in the audit log.", "reason_required", "reason");
  await setUserStatus(db, actor.userId, userId, status, reason?.trim() || null, ctx);
}

/** For a staff member who lost their authenticator: they set it up again at the next sign-in. */
export async function resetUserMfa(db: Db, actor: Actor, userId: string, ctx: Ctx) {
  need(actor, "users.manage");
  await guardTarget(db, actor, userId);
  await db.update(users).set({ mfaSecretEnc: null, mfaEnabledAt: null, updatedAt: ctx.now ?? new Date() }).where(eq(users.id, userId));
  await invalidateAllSessions(db, userId);
  await audit(db, ctx, "user.mfa_reset", { actor: actor.userId, targetType: "user", targetId: userId });
}

const SHOP_TRANSITIONS = {
  approve: { from: ["pending_approval"], to: "approved" },
  suspend: { from: ["approved", "pending_approval"], to: "suspended" },
  reinstate: { from: ["suspended"], to: "approved" },
} as const;

export async function listShops(db: Db, actor: Actor, status?: string) {
  need(actor, "sellers.review");
  return db.select({ id: shops.id, name: shops.name, handle: shops.handle, status: shops.status, createdAt: shops.createdAt, owner: users.fullName, email: users.email })
    .from(shops).innerJoin(users, eq(users.id, shops.ownerUserId))
    .where(status ? eq(shops.status, status as typeof shops.$inferSelect.status) : undefined)
    .orderBy(sql`CASE WHEN ${shops.status} = 'pending_approval' THEN 0 ELSE 1 END`, desc(shops.createdAt)).limit(200);
}

export async function reviewShop(db: Db, actor: Actor, shopId: string, decision: keyof typeof SHOP_TRANSITIONS, reason: string | null, ctx: Ctx) {
  need(actor, "sellers.review");
  const t = SHOP_TRANSITIONS[decision];
  if (!t) throw new BusinessError("Unknown decision.");
  if (decision === "suspend" && !reason?.trim()) throw new BusinessError("Give a reason; the reseller will see it.", "reason_required", "reason");
  const [row] = await db.update(shops).set({ status: t.to, updatedAt: ctx.now ?? new Date() })
    .where(and(eq(shops.id, shopId), inArray(shops.status, [...t.from]))).returning();
  if (!row) throw new BusinessError("This shop is not in a state where that applies. Reload the page.", "state");
  if (decision === "approve") await activateUsers(db, [row.ownerUserId], ctx.now ?? new Date()); // they can sign in now
  await audit(db, ctx, `shop.${decision}`, { actor: actor.userId, targetType: "shop", targetId: shopId, metadata: { reason: reason?.trim() || null } });
  const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, row.ownerUserId));
  const body = { approve: `Your shop ${row.name} is approved.`, suspend: `Your shop ${row.name} is suspended:\n${reason?.trim()}`, reinstate: `Your shop ${row.name} is active again.` }[decision];
  if (owner) await queueEmail(db, { to: owner.email, template: `shop_${decision}`, subject: `Smarttime shop: ${row.name}`, body });
  return row;
}

export async function auditPage(db: Db, actor: Actor, opts: { action?: string; before?: number; limit?: number } = {}) {
  need(actor, "audit.read");
  const limit = Math.min(opts.limit ?? 50, 200);
  const rows = await db.select({ log: auditLogs, actor: users.email }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .where(and(opts.action ? ilike(auditLogs.action, `${like(opts.action)}%`) : undefined, opts.before ? sql`${auditLogs.id} < ${opts.before}` : undefined))
    .orderBy(desc(auditLogs.id)).limit(limit + 1);
  return { rows: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1].log.id : null };
}
