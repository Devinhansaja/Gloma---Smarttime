import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { testDb } from "../support/db";
import type { Db } from "@/server/db/client";
import { auditLogs, authTokens, emailOutbox, sessions, shops, userRoles, users } from "@/server/db/schema";
import * as auth from "@/server/auth/service";
import { hashPassword } from "@/server/lib/crypto";
import { totpAt } from "@/server/auth/totp";

let db: Db, close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(async () => close());

const ctx = (ip = "10.0.0.1"): auth.Ctx => ({ ip, userAgent: "vitest" });
const APP = "http://localhost:3100";
const signup = (o: Partial<auth.SellerSignup> = {}): auth.SellerSignup => ({
  fullName: "Test Seller", email: "seller@example.test", phone: "0771234567", password: "letters and 123",
  shopName: "Test Shop", handle: "test-shop", district: "Kandy", acceptTerms: true, ...o,
});
/** Pull the token out of the last dev-outbox email to this address. */
async function lastLink(to: string) {
  const rows = await db.select().from(emailOutbox).where(eq(emailOutbox.toAddress, to)).orderBy(sql`${emailOutbox.createdAt} desc`).limit(1);
  return rows[0].bodyText.match(/token=([\w-]+)/)![1];
}

describe("seller registration and email verification", () => {
  it("creates user, profile, shop and a shop-scoped seller role in one go", async () => {
    const r = await auth.registerSeller(db, signup(), ctx(), { autoApprove: false, appUrl: APP });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [u] = await db.select().from(users).where(eq(users.id, r.value.userId));
    expect(u.status).toBe("pending_verification");
    expect(u.passwordHash).not.toContain("letters");
    const [s] = await db.select().from(shops).where(eq(shops.id, r.value.shopId));
    expect(s.status).toBe("pending_approval");
    const roles = await db.select().from(userRoles).where(eq(userRoles.userId, u.id));
    expect(roles).toEqual([expect.objectContaining({ role: "seller", shopId: s.id, organizationId: null })]);
  });

  it("rejects a duplicate email and a taken or reserved handle", async () => {
    const dupEmail = await auth.registerSeller(db, signup({ handle: "other-shop" }), ctx(), { autoApprove: false, appUrl: APP });
    expect(dupEmail.ok || dupEmail.code).toBe("email_taken");
    const dupHandle = await auth.registerSeller(db, signup({ email: "x@example.test" }), ctx(), { autoApprove: false, appUrl: APP });
    expect(dupHandle.ok || dupHandle.code).toBe("handle_taken");
    expect(await auth.handleAvailable(db, "admin")).toBe(false);
  });

  it("blocks sign-in until Smarttime approves the shop and the email is verified; the link works once", async () => {
    const waiting = await auth.signIn(db, "seller@example.test", "letters and 123", ctx());
    expect(waiting.ok || waiting.code).toBe("pending_approval");
    await db.update(shops).set({ status: "approved" }).where(eq(shops.handle, "test-shop"));
    const before = await auth.signIn(db, "seller@example.test", "letters and 123", ctx());
    expect(before.ok || before.code).toBe("unverified");
    const token = await lastLink("seller@example.test");
    expect((await auth.verifyEmail(db, token, ctx())).ok).toBe(true);
    expect((await auth.verifyEmail(db, token, ctx())).ok).toBe(false); // single use
    const after = await auth.signIn(db, "SELLER@example.test ", "letters and 123", ctx());
    expect(after.ok).toBe(true);
    if (after.ok) expect(after.value.mfa).toBe("none");
  });
});

describe("sign-in, sessions and sign-out", () => {
  it("gives the same error for a wrong password and an unknown email", async () => {
    const a = await auth.signIn(db, "seller@example.test", "wrong password 1", ctx("10.0.0.2"));
    const b = await auth.signIn(db, "nobody@example.test", "wrong password 1", ctx("10.0.0.2"));
    expect(a.ok).toBe(false); expect(b.ok).toBe(false);
    if (!a.ok && !b.ok) expect(a.error).toBe(b.error);
  });

  it("stores only a hash of the session token and validates it", async () => {
    const r = await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.3"));
    if (!r.ok) throw new Error(r.error);
    const stored = await db.select().from(sessions).where(eq(sessions.userId, r.value.userId));
    expect(stored.some((s) => s.id === r.value.token)).toBe(false);
    const v = await auth.validateSession(db, r.value.token);
    expect(v?.user.email).toBe("seller@example.test");
    expect(v?.user).not.toHaveProperty("passwordHash");
    await auth.invalidateSession(db, r.value.token);
    expect(await auth.validateSession(db, r.value.token)).toBeNull();
  });

  it("expires sessions and extends active ones (sliding)", async () => {
    const r = await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.4"));
    if (!r.ok) throw new Error(r.error);
    const late = new Date(Date.now() + auth.SESSION_TTL_MS * 0.75);
    const v = await auth.validateSession(db, r.value.token, late);
    expect(v?.renewed).toBe(true);
    expect(await auth.validateSession(db, r.value.token, new Date(late.getTime() + auth.SESSION_TTL_MS + 1000))).toBeNull();
  });

  it("rate-limits repeated attempts on one account", async () => {
    let last: Awaited<ReturnType<typeof auth.signIn>> | undefined;
    for (let i = 0; i < 6; i++) last = await auth.signIn(db, "limit@example.test", "wrong password 1", ctx(`10.1.0.${i}`));
    expect(last!.ok || last!.code).toBe("rate_limited");
  });

  it("suspension ends existing sessions and blocks new ones", async () => {
    const r = await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.5"));
    if (!r.ok) throw new Error(r.error);
    await auth.setUserStatus(db, r.value.userId, r.value.userId, "suspended", "test", ctx());
    expect(await auth.validateSession(db, r.value.token)).toBeNull();
    const again = await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.6"));
    expect(again.ok || again.code).toBe("suspended");
    await auth.setUserStatus(db, r.value.userId, r.value.userId, "active", null, ctx());
  });
});

describe("password reset", () => {
  it("answers the same for unknown emails and sends nothing", async () => {
    await auth.requestPasswordReset(db, "ghost@example.test", ctx(), APP);
    expect(await db.select().from(emailOutbox).where(eq(emailOutbox.toAddress, "ghost@example.test"))).toHaveLength(0);
  });

  it("resets once, signs out everywhere, and the old password stops working", async () => {
    const s = await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.7"));
    if (!s.ok) throw new Error(s.error);
    await auth.requestPasswordReset(db, "seller@example.test", ctx(), APP);
    const token = await lastLink("seller@example.test");
    expect((await auth.resetPassword(db, token, "new password 456", ctx())).ok).toBe(true);
    expect((await auth.resetPassword(db, token, "another pass 789", ctx())).ok).toBe(false);
    expect(await auth.validateSession(db, s.value.token)).toBeNull();
    expect((await auth.signIn(db, "seller@example.test", "letters and 123", ctx("10.0.0.8"))).ok).toBe(false);
    expect((await auth.signIn(db, "seller@example.test", "new password 456", ctx("10.0.0.9"))).ok).toBe(true);
  });

  it("rejects expired reset links", async () => {
    await auth.requestPasswordReset(db, "seller@example.test", ctx("10.2.0.1"), APP);
    const token = await lastLink("seller@example.test");
    const r = await auth.resetPassword(db, token, "new password 999", { ...ctx(), now: new Date(Date.now() + 2 * 3600_000) });
    expect(r.ok).toBe(false);
    const [row] = await db.select().from(authTokens).where(and(eq(authTokens.purpose, "password_reset")));
    expect(row.tokenHash).not.toBe(token);
  });
});

describe("staff MFA", () => {
  const key = Buffer.alloc(32, 9);
  it("forces enrolment for a super admin, and only a valid code completes the session", async () => {
    const [u] = await db.insert(users).values({ email: "admin@example.test", fullName: "Admin", passwordHash: await hashPassword("admin pass 123"), status: "active", emailVerifiedAt: new Date() }).returning();
    await db.insert(userRoles).values({ userId: u.id, role: "super_admin" });
    const r = await auth.signIn(db, "admin@example.test", "admin pass 123", ctx("10.3.0.1"));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.mfa).toBe("enroll");
    let v = await auth.validateSession(db, r.value.token);
    expect(v?.session.mfaVerified).toBe(false);

    const enr = await auth.beginMfaEnrollment(db, u.id, key);
    expect(enr?.url).toContain("otpauth://totp/");
    const [stored] = await db.select().from(users).where(eq(users.id, u.id));
    expect(stored.mfaSecretEnc).not.toContain(enr!.secret); // encrypted at rest

    expect((await auth.verifyMfa(db, u.id, v!.session.sessionId, "000000", key, ctx())).ok).toBe(false);
    expect((await auth.verifyMfa(db, u.id, v!.session.sessionId, totpAt(enr!.secret, Date.now()), key, ctx())).ok).toBe(true);
    v = await auth.validateSession(db, r.value.token);
    expect(v?.session.mfaVerified).toBe(true);

    const second = await auth.signIn(db, "admin@example.test", "admin pass 123", ctx("10.3.0.2"));
    expect(second.ok && second.value.mfa).toBe("verify");
  });
});

describe("audit trail", () => {
  it("records security events and cannot be edited or deleted", async () => {
    const rows = await db.select({ action: auditLogs.action }).from(auditLogs);
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ["seller.registered", "user.email_verified", "auth.signin", "auth.signin_failed", "auth.password_reset", "user.suspended", "auth.mfa_enabled"]) expect(actions).toContain(a);
    await expect(db.execute(sql`update audit_logs set action = 'x'`)).rejects.toThrow();
    await expect(db.execute(sql`delete from audit_logs`)).rejects.toThrow();
  });
});
