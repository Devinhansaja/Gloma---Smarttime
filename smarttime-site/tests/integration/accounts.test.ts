import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { testDb } from "../support/db";
import type { Db } from "@/server/db/open";
import { auditLogs, organizations, sessions, shops, userRoles, users } from "@/server/db/schema";
import { grantsOf, registerSeller, signIn, type Ctx } from "@/server/auth/service";
import type { Role } from "@/server/auth/rbac";
import type { Actor } from "@/server/auth/actor";
import * as accounts from "@/server/admin/accounts";
import * as admin from "@/server/admin/service";
import * as supplier from "@/server/supplier/service";

let db: Db, close: () => Promise<void>;
const ctx: Ctx = { ip: "10.8.0.1", userAgent: "vitest" };
const APP = "http://localhost:3100";
let adminA: Actor, supportA: Actor;

async function staff(email: string, role: Role): Promise<Actor> {
  const [u] = await db.insert(users).values({ email, fullName: role, status: "active" }).returning();
  await db.insert(userRoles).values({ userId: u.id, role });
  return { userId: u.id, grants: await grantsOf(db, u.id) };
}

beforeAll(async () => {
  ({ db, close } = await testDb());
  adminA = await staff("admin@acc.test", "platform_admin");
  supportA = await staff("support@acc.test", "support_officer");
});
afterAll(async () => close());

describe("sign-up waits for Smarttime's approval", () => {
  it("a reseller who signed up can sign in only after their shop is approved (approval also confirms the account)", async () => {
    const r = await registerSeller(db, { fullName: "Self Signup", email: "self@acc.test", phone: "0771234567", password: "self pass 123", shopName: "Self Shop", handle: "self-shop", district: "Colombo", acceptTerms: true }, ctx, { autoApprove: false, appUrl: APP });
    if (!r.ok) throw new Error(r.error);
    expect((await signIn(db, "self@acc.test", "self pass 123", { ...ctx, ip: "10.8.0.2" }))).toMatchObject({ ok: false, code: "pending_approval" });
    await admin.reviewShop(db, adminA, r.value.shopId, "approve", null, ctx);
    expect((await signIn(db, "self@acc.test", "self pass 123", { ...ctx, ip: "10.8.0.3" })).ok).toBe(true);
  });

  it("a supplier can be approved before sending documents, and can then sign in", async () => {
    const r = await supplier.registerSupplier(db, { fullName: "Supp", email: "supp@acc.test", phone: "0771234567", password: "supp pass 123", businessName: "Supp Co", district: "Colombo", address: "1 Main St", acceptTerms: true }, ctx, { appUrl: APP });
    expect(await signIn(db, "supp@acc.test", "supp pass 123", { ...ctx, ip: "10.8.0.4" })).toMatchObject({ ok: false, code: "pending_approval" });
    await supplier.reviewSupplier(db, adminA, r.organizationId, "approve", null, ctx);
    expect((await signIn(db, "supp@acc.test", "supp pass 123", { ...ctx, ip: "10.8.0.5" })).ok).toBe(true);
  });
});

describe("accounts made by Smarttime", () => {
  it("creates an approved reseller with a temporary password they must change", async () => {
    await expect(accounts.createAccount(db, supportA, { kind: "reseller", fullName: "New One", email: "new@acc.test", phone: "0771234567", shopName: "New Shop", handle: "new-shop" }, ctx)).rejects.toBeInstanceOf(Error);
    const r = await accounts.createAccount(db, adminA, { kind: "reseller", fullName: "New One", email: "New@Acc.test", phone: "077 123 4567", shopName: "New Shop", handle: "new-shop" }, ctx);
    expect(r.email).toBe("new@acc.test");
    expect(r.password).toHaveLength(16);
    const [u] = await db.select().from(users).where(eq(users.id, r.userId));
    expect(u).toMatchObject({ status: "active", mustChangePassword: true });
    expect(u.passwordHash).not.toContain(r.password);
    const [s] = await db.select().from(shops).where(eq(shops.ownerUserId, r.userId));
    expect(s).toMatchObject({ status: "approved", handle: "new-shop" });
    const login = await signIn(db, "new@acc.test", r.password, { ...ctx, ip: "10.8.1.1" });
    expect(login.ok).toBe(true);
    await expect(accounts.createAccount(db, adminA, { kind: "reseller", fullName: "Dup", email: "new@acc.test", phone: "0771234567", shopName: "Dup Shop", handle: "dup-shop" }, ctx)).rejects.toThrow(/already an account/);
    await expect(accounts.createAccount(db, adminA, { kind: "reseller", fullName: "Dup", email: "dup@acc.test", phone: "0771234567", shopName: "Dup Shop", handle: "new-shop" }, ctx)).rejects.toThrow(/taken/);
  });

  it("creates an approved supplier with a main warehouse", async () => {
    const r = await accounts.createAccount(db, adminA, { kind: "supplier", fullName: "Sup Owner", email: "sup2@acc.test", phone: "0771234567", businessName: "Sup Two" }, ctx);
    const g = await grantsOf(db, r.userId);
    expect(g[0].role).toBe("supplier_owner");
    const [o] = await db.select().from(organizations).where(eq(organizations.id, g[0].organizationId!));
    expect(o.status).toBe("approved");
    expect((await signIn(db, "sup2@acc.test", r.password, { ...ctx, ip: "10.8.1.2" })).ok).toBe(true);
  });

  it("a temporary password replaces the old one, ends sessions, and is never stored readable; staff accounts are refused", async () => {
    const r = await accounts.createAccount(db, adminA, { kind: "reseller", fullName: "Temp", email: "temp@acc.test", phone: "0771234567", shopName: "Temp Shop", handle: "temp-shop" }, ctx);
    const login = await signIn(db, "temp@acc.test", r.password, { ...ctx, ip: "10.8.2.1" });
    if (!login.ok) throw new Error(login.error);
    await accounts.changeOwnPassword(db, r.userId, "x", "my own pass 99", ctx);
    expect((await db.select().from(users).where(eq(users.id, r.userId)))[0].mustChangePassword).toBe(false);
    await expect(accounts.issueTemporaryPassword(db, supportA, r.userId, ctx)).rejects.toBeInstanceOf(Error); // needs users.manage
    const t = await accounts.issueTemporaryPassword(db, adminA, r.userId, ctx);
    expect((await db.select().from(sessions).where(eq(sessions.userId, r.userId)))).toHaveLength(0);
    expect((await signIn(db, "temp@acc.test", "my own pass 99", { ...ctx, ip: "10.8.2.2" })).ok).toBe(false);
    expect((await signIn(db, "temp@acc.test", t.password, { ...ctx, ip: "10.8.2.3" })).ok).toBe(true);
    expect((await db.select().from(users).where(eq(users.id, r.userId)))[0].mustChangePassword).toBe(true);
    await expect(accounts.issueTemporaryPassword(db, adminA, supportA.userId, ctx)).rejects.toThrow(/Staff accounts/);
    await expect(accounts.issueTemporaryPassword(db, adminA, adminA.userId, ctx)).rejects.toThrow(/own password/);
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, "admin.temporary_password"));
    expect(JSON.stringify(logs)).not.toContain(t.password);
    await expect(accounts.changeOwnPassword(db, r.userId, "x", "short", ctx)).rejects.toThrow(/10 characters/);
  });
});
