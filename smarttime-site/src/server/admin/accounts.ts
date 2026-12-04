/**
 * Accounts made or opened by Smarttime staff.
 * - Resellers and suppliers may sign up themselves, but can only sign in once Smarttime approves their shop or
 *   business (see signIn). Approving also activates the account (no email confirmation needed: staff vouched for it).
 * - Staff can create a reseller or supplier account directly: it is approved at once.
 * - Staff can issue a temporary password for a reseller or supplier (to send them, e.g. on WhatsApp). It is shown
 *   once and never stored readable; the person must choose their own password at the next sign-in.
 * Passwords people choose themselves are stored only as hashes, so nobody (staff included) can ever read them.
 */
import { randomBytes, randomInt } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/open";
import { organizations, sessions, shops, userRoles, users, warehouses } from "../db/schema";
import { audit, handleAvailable, invalidateAllSessions, type Ctx } from "../auth/service";
import { BusinessError, need, type Actor } from "../auth/actor";
import { hashPassword } from "../lib/crypto";
import { STAFF_ROLES, type Role } from "../auth/rbac";
import { emailSchema, handleSchema, passwordSchema, phoneSchema } from "../auth/validation";

/** 16 characters from letters, digits and a few symbols, with at least one of each kind; easy to read out (no 0/O, 1/l/I). */
export function temporaryPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%*-+?"];
  const all = sets.join("");
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < 16) chars.push(all[randomBytes(1)[0] % all.length]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  const p = chars.join("");
  passwordSchema.parse(p);
  return p;
}

/** Marks these users active and their email confirmed (staff approved them). Only accounts still waiting change. */
export async function activateUsers(db: Db | Parameters<Parameters<Db["transaction"]>[0]>[0], userIds: string[], now: Date) {
  if (!userIds.length) return;
  await db.update(users).set({ status: "active", emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, ${now})`, updatedAt: now })
    .where(and(inArray(users.id, userIds), eq(users.status, "pending_verification")));
}

export type NewAccount =
  | { kind: "reseller"; fullName: string; email: string; phone: string; shopName: string; handle: string; district?: string | null }
  | { kind: "supplier"; fullName: string; email: string; phone: string; businessName: string; district?: string | null; address?: string | null };

/** Creates an approved reseller (with their shop) or supplier (with their business and a main warehouse). Returns the temporary password, to show once. */
export async function createAccount(db: Db, actor: Actor, input: NewAccount, ctx: Ctx) {
  need(actor, "users.manage");
  need(actor, input.kind === "reseller" ? "sellers.review" : "suppliers.review");
  const now = ctx.now ?? new Date();
  const fullName = input.fullName.trim();
  if (fullName.length < 2) throw new BusinessError("Enter their name.", "invalid", "fullName");
  const email = emailSchema.safeParse(input.email);
  if (!email.success) throw new BusinessError("Enter a valid email address.", "invalid", "email");
  const phone = phoneSchema.safeParse(input.phone);
  if (!phone.success) throw new BusinessError("Enter a Sri Lankan mobile number, e.g. 07X XXX XXXX.", "invalid", "phone");
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.data));
  if (exists) throw new BusinessError("There is already an account with this email. Find it in Users and issue a temporary password instead.", "email_taken", "email");
  let handle = "";
  if (input.kind === "reseller") {
    if (input.shopName.trim().length < 3) throw new BusinessError("Shop names need at least 3 characters.", "invalid", "shopName");
    const h = handleSchema.safeParse(input.handle);
    if (!h.success) throw new BusinessError("Shop link: 3–40 letters, numbers or hyphens.", "invalid", "handle");
    if (!(await handleAvailable(db, h.data))) throw new BusinessError("That shop link is taken. Try another.", "handle_taken", "handle");
    handle = h.data;
  } else if (input.businessName.trim().length < 2) throw new BusinessError("Enter the business name.", "invalid", "businessName");

  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const out = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({
      email: email.data, passwordHash, fullName, phone: phone.data, status: "active", emailVerifiedAt: now, mustChangePassword: true,
    }).returning({ id: users.id });
    if (input.kind === "reseller") {
      const [s] = await tx.insert(shops).values({ ownerUserId: u.id, name: input.shopName.trim(), handle, status: "approved" }).returning({ id: shops.id });
      await tx.insert(userRoles).values({ userId: u.id, role: "seller", shopId: s.id });
      return { userId: u.id, targetType: "shop", targetId: s.id };
    }
    const [o] = await tx.insert(organizations).values({
      name: input.businessName.trim(), contactEmail: email.data, contactPhone: phone.data, district: input.district ?? null, address: input.address?.trim() || null,
      status: "approved", reviewedBy: actor.userId, reviewedAt: now,
    }).returning({ id: organizations.id });
    await tx.insert(userRoles).values({ userId: u.id, role: "supplier_owner", organizationId: o.id });
    await tx.insert(warehouses).values({ organizationId: o.id, code: "MAIN", name: "Main store", district: input.district ?? null });
    return { userId: u.id, targetType: "organization", targetId: o.id };
  });
  await audit(db, ctx, "admin.account_created", { actor: actor.userId, targetType: "user", targetId: out.userId, metadata: { kind: input.kind, [out.targetType]: out.targetId } });
  return { userId: out.userId, email: email.data, password };
}

/** A new temporary password for a reseller or supplier, shown once. Their sessions end; they choose their own at next sign-in. */
export async function issueTemporaryPassword(db: Db, actor: Actor, userId: string, ctx: Ctx) {
  need(actor, "users.manage");
  if (!/^[0-9a-f-]{36}$/.test(userId)) throw new BusinessError("Account not found.", "not_found");
  if (userId === actor.userId) throw new BusinessError("Change your own password from your account, not here.", "self");
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId));
  if (!u) throw new BusinessError("Account not found.", "not_found");
  const roles = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
  if (roles.some((r) => STAFF_ROLES.includes(r.role as Role))) throw new BusinessError("Staff accounts reset their own password with “Forgot password”.", "staff");
  const password = temporaryPassword();
  const now = ctx.now ?? new Date();
  await db.update(users).set({ passwordHash: await hashPassword(password), mustChangePassword: true, updatedAt: now }).where(eq(users.id, u.id));
  await invalidateAllSessions(db, u.id);
  await audit(db, ctx, "admin.temporary_password", { actor: actor.userId, targetType: "user", targetId: u.id });
  return { email: u.email, password };
}

/** The signed-in person chooses their own password (after a temporary one, or any time). Other sessions end. */
export async function changeOwnPassword(db: Db, userId: string, sessionId: string, newPassword: string, ctx: Ctx) {
  const p = passwordSchema.safeParse(newPassword);
  if (!p.success) throw new BusinessError(p.error.issues[0]?.message ?? "Choose a stronger password.", "weak", "password");
  const now = ctx.now ?? new Date();
  await db.update(users).set({ passwordHash: await hashPassword(p.data), mustChangePassword: false, updatedAt: now }).where(eq(users.id, userId));
  await db.delete(sessions).where(and(eq(sessions.userId, userId), sql`${sessions.id} <> ${sessionId}`));
  await audit(db, ctx, "user.password_changed", { actor: userId, targetType: "user", targetId: userId });
}
