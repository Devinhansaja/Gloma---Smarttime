/**
 * Authentication service. Framework-free: every function takes the database handle, so the same code runs
 * in server actions, route handlers and integration tests. Cookies live in ./session.ts.
 */
import { and, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { auditLogs, authTokens, emailOutbox, organizations, rateLimits, sellerProfiles, sessions, shops, userRoles, users } from "../db/schema";
import { decrypt, dummyHash, encrypt, hashPassword, needsRehash, randomToken, sha256, verifyPassword } from "../lib/crypto";
import { isRole, requiresMfa, type Grant } from "./rbac";
import { newTotpSecret, otpauthUrl, verifyTotp } from "./totp";

export type Ctx = { ip?: string | null; userAgent?: string | null; now?: Date };
export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string; code: string; field?: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (code: string, error: string, field?: string): Result<never> => ({ ok: false, code, error, field });

export const SESSION_TTL_MS = 30 * 24 * 3600_000; // 30 days, sliding
export const STAFF_SESSION_TTL_MS = 12 * 3600_000; // 12 hours for staff accounts
const VERIFY_TTL_MS = 48 * 3600_000;
const RESET_TTL_MS = 60 * 60_000;
export const TERMS_VERSION = "draft-2026-12"; // seller terms are a draft until approved by Smarttime (business policy)

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const normalizePhone = (p: string) => {
  const d = p.replace(/[\s-]/g, "");
  return d.startsWith("+94") ? "0" + d.slice(3) : d;
};

// ---------------------------------------------------------------- audit + email

export async function audit(db: Db, ctx: Ctx, action: string, e: { actor?: string | null; targetType?: string; targetId?: string; metadata?: Record<string, unknown> } = {}) {
  await db.insert(auditLogs).values({
    action, actorUserId: e.actor ?? null, targetType: e.targetType, targetId: e.targetId,
    ip: ctx.ip ?? null, userAgent: ctx.userAgent?.slice(0, 300) ?? null, metadata: e.metadata,
  });
}

/** No email provider is configured, so messages are stored in the development outbox and never sent. */
export async function queueEmail(db: Db, m: { to: string; subject: string; body: string; template: string }) {
  await db.insert(emailOutbox).values({ toAddress: m.to, subject: m.subject, bodyText: m.body, template: m.template });
}

// ---------------------------------------------------------------- rate limiting

/** Fixed-window counter. Returns false once `limit` hits are used up in the window. */
export async function rateLimit(db: Db, key: string, limit: number, windowMs: number, now = new Date()): Promise<boolean> {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await db.insert(rateLimits).values({ key, windowStart, hits: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { hits: sql`${rateLimits.hits} + 1` } })
    .returning({ hits: rateLimits.hits });
  return row.hits <= limit;
}

/** Current hits in the window without adding one (for limits that count failures only). */
export async function rateLimitHits(db: Db, key: string, windowMs: number, now = new Date()): Promise<number> {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await db.select({ hits: rateLimits.hits }).from(rateLimits).where(and(eq(rateLimits.key, key), eq(rateLimits.windowStart, windowStart)));
  return row?.hits ?? 0;
}

export async function pruneRateLimits(db: Db, now = new Date()) {
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(now.getTime() - 24 * 3600_000)));
}

// ---------------------------------------------------------------- grants

export async function grantsOf(db: Db, userId: string): Promise<Grant[]> {
  const rows = await db.select({ role: userRoles.role, organizationId: userRoles.organizationId, shopId: userRoles.shopId })
    .from(userRoles).where(eq(userRoles.userId, userId));
  return rows.filter((r) => isRole(r.role)) as Grant[];
}

// ---------------------------------------------------------------- one-time tokens

export async function issueToken(db: Db, userId: string, purpose: "email_verification" | "password_reset", ttl: number, now: Date) {
  const token = randomToken();
  // Only one live token per purpose: older ones stop working.
  await db.update(authTokens).set({ usedAt: now }).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({ userId, purpose, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + ttl) });
  return token;
}

/** Marks the token used and returns its user, or null when unknown, used or expired. Single use even under races. */
async function consumeToken(db: Db, token: string, purpose: "email_verification" | "password_reset", now: Date) {
  const [row] = await db.update(authTokens).set({ usedAt: now })
    .where(and(eq(authTokens.tokenHash, sha256(token)), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt), gt(authTokens.expiresAt, now)))
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}

// ---------------------------------------------------------------- sessions

export type SessionInfo = { sessionId: string; userId: string; expiresAt: Date; mfaVerified: boolean };

export async function createSession(db: Db, userId: string, ctx: Ctx, opts: { staff: boolean; mfaVerified: boolean }) {
  const now = ctx.now ?? new Date();
  const token = randomToken();
  const expiresAt = new Date(now.getTime() + (opts.staff ? STAFF_SESSION_TTL_MS : SESSION_TTL_MS));
  await db.insert(sessions).values({
    id: sha256(token), userId, expiresAt, lastSeenAt: now, mfaVerifiedAt: opts.mfaVerified ? now : null,
    ip: ctx.ip ?? null, userAgent: ctx.userAgent?.slice(0, 300) ?? null,
  });
  return { token, expiresAt };
}

/**
 * Validates a cookie token. Expired sessions and sessions of users who are no longer active are rejected and removed.
 * Sliding expiry: once less than half the lifetime remains, the session is extended (returned as `renewed`).
 */
export async function validateSession(db: Db, token: string, now = new Date()) {
  if (!token || token.length > 200) return null;
  const id = sha256(token);
  const [row] = await db.select({ s: sessions, u: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(eq(sessions.id, id));
  if (!row) return null;
  if (row.s.expiresAt <= now || row.u.status !== "active") {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null;
  }
  const grants = await grantsOf(db, row.u.id);
  const ttl = grants.some((g) => ["super_admin", "platform_admin", "finance_officer", "support_officer"].includes(g.role)) ? STAFF_SESSION_TTL_MS : SESSION_TTL_MS;
  let expiresAt = row.s.expiresAt, renewed = false;
  if (expiresAt.getTime() - now.getTime() < ttl / 2) {
    expiresAt = new Date(now.getTime() + ttl); renewed = true;
    await db.update(sessions).set({ expiresAt, lastSeenAt: now }).where(eq(sessions.id, id));
  } else if (now.getTime() - row.s.lastSeenAt.getTime() > 3600_000) {
    await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, id));
  }
  const { passwordHash: _p, mfaSecretEnc: _m, ...user } = row.u;
  return { session: { sessionId: id, userId: row.u.id, expiresAt, mfaVerified: !!row.s.mfaVerifiedAt } satisfies SessionInfo, user, grants, renewed };
}

export async function invalidateSession(db: Db, token: string) {
  await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function invalidateAllSessions(db: Db, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

// ---------------------------------------------------------------- seller registration

export type SellerSignup = {
  fullName: string; email: string; phone: string; password: string;
  shopName: string; handle: string; district?: string; acceptTerms: boolean;
};

export const RESERVED_HANDLES = new Set(["admin", "api", "seller", "supplier", "shop", "signin", "signup", "create-shop", "checkout", "track", "help", "support", "smarttime", "www", "static", "assets"]);

export async function handleAvailable(db: Db, handle: string) {
  if (RESERVED_HANDLES.has(handle)) return false;
  const [row] = await db.select({ id: shops.id }).from(shops).where(eq(shops.handle, handle));
  return !row;
}

export async function registerSeller(db: Db, input: SellerSignup, ctx: Ctx, opts: { autoApprove: boolean; appUrl: string }): Promise<Result<{ userId: string; shopId: string }>> {
  const now = ctx.now ?? new Date();
  if (!(await rateLimit(db, `register:ip:${ctx.ip ?? "?"}`, 10, 3600_000, now))) return fail("rate_limited", "Too many sign-ups from this network. Please try again later.");
  const email = normalizeEmail(input.email);
  const handle = input.handle.trim().toLowerCase();
  if (!input.acceptTerms) return fail("terms", "Please accept the reseller terms to continue.", "acceptTerms");
  if (!(await handleAvailable(db, handle))) return fail("handle_taken", "That shop link is taken. Try another.", "handle");
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) return fail("email_taken", "An account with this email already exists. Sign in instead, or reset your password.", "email");

  const passwordHash = await hashPassword(input.password);
  try {
    const out = await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({ email, passwordHash, fullName: input.fullName.trim(), phone: normalizePhone(input.phone), status: "pending_verification" }).returning({ id: users.id });
      await tx.insert(sellerProfiles).values({ userId: u.id, district: input.district ?? null, termsAcceptedAt: now, termsVersion: TERMS_VERSION });
      const [s] = await tx.insert(shops).values({ ownerUserId: u.id, name: input.shopName.trim(), handle, status: opts.autoApprove ? "approved" : "pending_approval" }).returning({ id: shops.id });
      await tx.insert(userRoles).values({ userId: u.id, role: "seller", shopId: s.id });
      return { userId: u.id, shopId: s.id };
    });
    const token = await issueToken(db, out.userId, "email_verification", VERIFY_TTL_MS, now);
    await queueEmail(db, {
      to: email, template: "verify_email", subject: "Confirm your email for Smarttime",
      body: `Hello ${input.fullName.trim()},\n\nConfirm your email to open your shop:\n${opts.appUrl}/verify-email?token=${token}\n\nThis link works for 48 hours. If you did not sign up, ignore this email.`,
    });
    await audit(db, ctx, "seller.registered", { actor: out.userId, targetType: "shop", targetId: out.shopId, metadata: { handle } });
    return ok(out);
  } catch (e) {
    // Unique violations from a concurrent sign-up with the same email or handle.
    const msg = String((e as { cause?: { message?: string } }).cause?.message ?? (e as Error).message);
    if (msg.includes("shops_handle_uq")) return fail("handle_taken", "That shop link is taken. Try another.", "handle");
    if (msg.includes("users_email_uq")) return fail("email_taken", "An account with this email already exists.", "email");
    throw e;
  }
}

export async function verifyEmail(db: Db, token: string, ctx: Ctx): Promise<Result<{ userId: string }>> {
  const now = ctx.now ?? new Date();
  const userId = await consumeToken(db, token, "email_verification", now);
  if (!userId) return fail("invalid_token", "This link is invalid or has expired. Request a new one from the sign-in page.");
  await db.update(users).set({ emailVerifiedAt: now, status: sql`CASE WHEN ${users.status} = 'pending_verification' THEN 'active'::user_status ELSE ${users.status} END`, updatedAt: now }).where(eq(users.id, userId));
  await audit(db, ctx, "user.email_verified", { actor: userId, targetType: "user", targetId: userId });
  return ok({ userId });
}

export async function resendVerification(db: Db, emailRaw: string, ctx: Ctx, appUrl: string) {
  const now = ctx.now ?? new Date();
  const email = normalizeEmail(emailRaw);
  if (!(await rateLimit(db, `verify:email:${email}`, 3, 3600_000, now))) return;
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || u.status !== "pending_verification") return; // same response either way
  const token = await issueToken(db, u.id, "email_verification", VERIFY_TTL_MS, now);
  await queueEmail(db, { to: email, template: "verify_email", subject: "Confirm your email for Smarttime", body: `Confirm your email:\n${appUrl}/verify-email?token=${token}\n\nThis link works for 48 hours.` });
}

// ---------------------------------------------------------------- sign in

export type SignInOutcome = { token: string; expiresAt: Date; userId: string; grants: Grant[]; mfa: "none" | "verify" | "enroll" };

const GENERIC = "That email and password don't match. Check them and try again.";

export async function signIn(db: Db, emailRaw: string, password: string, ctx: Ctx): Promise<Result<SignInOutcome>> {
  const now = ctx.now ?? new Date();
  const email = normalizeEmail(emailRaw);
  // Every attempt counts per network; only failures count per account, so a real user is never locked out by signing in.
  const WINDOW = 15 * 60_000, emailKey = `signin:email:${email}`;
  const ipOk = await rateLimit(db, `signin:ip:${ctx.ip ?? "?"}`, 30, WINDOW, now);
  const emailOk = (await rateLimitHits(db, emailKey, WINDOW, now)) < 5;
  const failed = () => rateLimit(db, emailKey, 5, WINDOW, now);
  if (!ipOk || !emailOk) {
    await audit(db, ctx, "auth.signin_rate_limited", { metadata: { email } });
    return fail("rate_limited", "Too many attempts. Wait 15 minutes, or reset your password.");
  }
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || !u.passwordHash) {
    await verifyPassword(password, await dummyHash()); // equal timing for unknown accounts
    await failed();
    await audit(db, ctx, "auth.signin_failed", { metadata: { email, reason: "unknown" } });
    return fail("invalid", GENERIC);
  }
  if (!(await verifyPassword(password, u.passwordHash))) {
    await failed();
    await audit(db, ctx, "auth.signin_failed", { actor: u.id, targetType: "user", targetId: u.id, metadata: { reason: "password" } });
    return fail("invalid", GENERIC);
  }
  // Resellers and suppliers can sign in only once Smarttime has approved their shop or business.
  const waiting = await awaitingApproval(db, u.id);
  if (waiting) {
    await audit(db, ctx, "auth.signin_blocked", { actor: u.id, targetType: "user", targetId: u.id, metadata: { reason: waiting } });
    return fail(waiting, waiting === "rejected"
      ? "Smarttime didn't approve this account. Contact Smarttime support."
      : "Your account is waiting for Smarttime to approve it. You can sign in as soon as it is approved.");
  }
  if (u.status === "pending_verification") return fail("unverified", "Confirm your email first. We can send the link again.");
  if (u.status === "suspended") {
    await audit(db, ctx, "auth.signin_blocked", { actor: u.id, targetType: "user", targetId: u.id, metadata: { status: u.status } });
    return fail("suspended", "This account is suspended. Contact Smarttime support.");
  }
  if (u.status !== "active") return fail("disabled", "This account is closed. Contact Smarttime support.");

  if (needsRehash(u.passwordHash)) await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, u.id));
  const grants = await grantsOf(db, u.id);
  const staff = grants.some((g) => ["super_admin", "platform_admin", "finance_officer", "support_officer"].includes(g.role));
  const mfa: SignInOutcome["mfa"] = u.mfaEnabledAt ? "verify" : requiresMfa(grants) ? "enroll" : "none";
  const { token, expiresAt } = await createSession(db, u.id, ctx, { staff, mfaVerified: mfa === "none" });
  await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, u.id));
  await audit(db, ctx, "auth.signin", { actor: u.id, targetType: "user", targetId: u.id, metadata: { mfa } });
  return ok({ token, expiresAt, userId: u.id, grants, mfa });
}

/** "pending_approval" / "rejected" when every shop or business of this reseller / supplier is still waiting or was turned down. Staff never wait. */
async function awaitingApproval(db: Db, userId: string): Promise<"pending_approval" | "rejected" | null> {
  const gs = await grantsOf(db, userId);
  if (gs.some((g) => ["super_admin", "platform_admin", "finance_officer", "support_officer", "customer", "courier_operator"].includes(g.role))) return null;
  const shopIds = gs.filter((g) => g.shopId).map((g) => g.shopId!);
  const orgIds = gs.filter((g) => g.organizationId).map((g) => g.organizationId!);
  if (!shopIds.length && !orgIds.length) return null;
  const [ss, os] = await Promise.all([
    shopIds.length ? db.select({ status: shops.status }).from(shops).where(inArray(shops.id, shopIds)) : [],
    orgIds.length ? db.select({ status: organizations.status }).from(organizations).where(inArray(organizations.id, orgIds)) : [],
  ]);
  const statuses = [...ss.map((s) => s.status as string), ...os.map((o) => o.status as string)];
  if (statuses.some((s) => s !== "pending_approval" && s !== "pending_verification" && s !== "under_review" && s !== "rejected")) return null;
  return statuses.every((s) => s === "rejected") ? "rejected" : "pending_approval";
}

// ---------------------------------------------------------------- password reset

/** Always behaves the same whether or not the email exists (no account enumeration). */
export async function requestPasswordReset(db: Db, emailRaw: string, ctx: Ctx, appUrl: string) {
  const now = ctx.now ?? new Date();
  const email = normalizeEmail(emailRaw);
  const allowed = (await rateLimit(db, `reset:email:${email}`, 3, 3600_000, now)) && (await rateLimit(db, `reset:ip:${ctx.ip ?? "?"}`, 10, 3600_000, now));
  if (!allowed) return;
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || u.status === "disabled") return;
  const token = await issueToken(db, u.id, "password_reset", RESET_TTL_MS, now);
  await queueEmail(db, { to: email, template: "password_reset", subject: "Reset your Smarttime password", body: `Reset your password:\n${appUrl}/reset-password?token=${token}\n\nThis link works for 1 hour and only once. If you did not ask for this, ignore this email; your password stays the same.` });
  await audit(db, ctx, "auth.password_reset_requested", { actor: u.id, targetType: "user", targetId: u.id });
}

export async function resetPassword(db: Db, token: string, newPassword: string, ctx: Ctx): Promise<Result<{ userId: string }>> {
  const now = ctx.now ?? new Date();
  const userId = await consumeToken(db, token, "password_reset", now);
  if (!userId) return fail("invalid_token", "This reset link is invalid or has expired. Ask for a new one.");
  const passwordHash = await hashPassword(newPassword);
  // Resetting by email also proves the address, so an unverified account becomes active.
  await db.update(users).set({
    passwordHash, updatedAt: now, emailVerifiedAt: sql`COALESCE(${users.emailVerifiedAt}, ${now})`,
    status: sql`CASE WHEN ${users.status} = 'pending_verification' THEN 'active'::user_status ELSE ${users.status} END`,
  }).where(eq(users.id, userId));
  await invalidateAllSessions(db, userId); // sign out everywhere
  await audit(db, ctx, "auth.password_reset", { actor: userId, targetType: "user", targetId: userId });
  return ok({ userId });
}

// ---------------------------------------------------------------- account status (admin)

export async function setUserStatus(db: Db, actorId: string, userId: string, status: "active" | "suspended" | "disabled", reason: string | null, ctx: Ctx) {
  await db.update(users).set({ status, suspendedReason: status === "active" ? null : reason, updatedAt: ctx.now ?? new Date() }).where(eq(users.id, userId));
  if (status !== "active") await invalidateAllSessions(db, userId);
  await audit(db, ctx, `user.${status}`, { actor: actorId, targetType: "user", targetId: userId, metadata: { reason } });
}

// ---------------------------------------------------------------- multi-factor authentication (TOTP)

export async function beginMfaEnrollment(db: Db, userId: string, key: Buffer) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new Error("No such user");
  if (u.mfaEnabledAt) return null;
  const secret = newTotpSecret();
  await db.update(users).set({ mfaSecretEnc: encrypt(secret, key) }).where(eq(users.id, userId));
  return { secret, url: otpauthUrl(secret, u.email) };
}

/** Confirms enrolment (first code) or a sign-in challenge, and marks the current session as MFA-verified. */
export async function verifyMfa(db: Db, userId: string, sessionId: string, code: string, key: Buffer, ctx: Ctx): Promise<Result> {
  const now = ctx.now ?? new Date();
  if (!(await rateLimit(db, `mfa:user:${userId}`, 5, 15 * 60_000, now))) return fail("rate_limited", "Too many codes tried. Wait 15 minutes.");
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u?.mfaSecretEnc) return fail("no_mfa", "Set up your authenticator app first.");
  if (!verifyTotp(decrypt(u.mfaSecretEnc, key), code, now.getTime())) {
    await audit(db, ctx, "auth.mfa_failed", { actor: userId, targetType: "user", targetId: userId });
    return fail("invalid_code", "That code is not right. Use the current 6-digit code from your app.", "code");
  }
  if (!u.mfaEnabledAt) {
    await db.update(users).set({ mfaEnabledAt: now }).where(eq(users.id, userId));
    await audit(db, ctx, "auth.mfa_enabled", { actor: userId, targetType: "user", targetId: userId });
  }
  await db.update(sessions).set({ mfaVerifiedAt: now }).where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
  await audit(db, ctx, "auth.mfa_verified", { actor: userId, targetType: "user", targetId: userId });
  return ok(undefined);
}

export async function pruneExpiredSessions(db: Db, now = new Date()) {
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
}
