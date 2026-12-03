import { describe, expect, it } from "vitest";
import { decrypt, encrypt, hashPassword, needsRehash, sha256, verifyPassword } from "@/server/lib/crypto";
import { base32Decode, base32Encode, totpAt, verifyTotp } from "@/server/auth/totp";
import { canAccessOrg, canAccessShop, assertShopAccess, AccessDenied, hasPermission, homeFor, requiresMfa, ROLES, ROLE_PERMISSIONS, type Grant } from "@/server/auth/rbac";
import { sellerSignupSchema, passwordSchema, phoneSchema, handleSchema } from "@/server/auth/validation";

describe("password hashing", () => {
  it("verifies the right password and rejects others", async () => {
    const h = await hashPassword("correct horse 42");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse 42", h)).toBe(true);
    expect(await verifyPassword("correct horse 43", h)).toBe(false);
  });
  it("salts every hash", async () => {
    expect(await hashPassword("same-password-1")).not.toBe(await hashPassword("same-password-1"));
  });
  it("rejects malformed stored hashes and null", async () => {
    expect(await verifyPassword("x", "plain-text")).toBe(false);
    expect(await verifyPassword("x", null)).toBe(false);
  });
  it("flags hashes made with other parameters for rehash", () => {
    expect(needsRehash("scrypt$1024$8$1$a$b")).toBe(true);
  });
});

describe("encryption at rest", () => {
  const key = Buffer.alloc(32, 1);
  it("round-trips and detects tampering", () => {
    const c = encrypt("JBSWY3DPEHPK3PXP", key);
    expect(decrypt(c, key)).toBe("JBSWY3DPEHPK3PXP");
    const parts = c.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decrypt(parts.join("."), key)).toThrow();
    expect(() => decrypt(c, Buffer.alloc(32, 2))).toThrow();
  });
  it("sha256 is stable hex", () => expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
});

describe("TOTP (RFC 6238)", () => {
  // RFC 6238 appendix B, SHA-1 secret "12345678901234567890"; 8-digit values truncated to the last 6 digits.
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC test vectors", () => {
    expect(totpAt(secret, 59_000)).toBe("287082");
    expect(totpAt(secret, 1111111109_000)).toBe("081804");
    expect(totpAt(secret, 1234567890_000)).toBe("005924");
    expect(totpAt(secret, 2000000000_000)).toBe("279037");
  });
  it("base32 round-trips", () => expect(base32Decode(secret).toString()).toBe("12345678901234567890"));
  it("accepts ±1 step and rejects older codes", () => {
    const t = 1_700_000_000_000;
    expect(verifyTotp(secret, totpAt(secret, t - 30_000), t)).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, t + 30_000), t)).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, t - 120_000), t)).toBe(false);
    expect(verifyTotp(secret, "abc123", t)).toBe(false);
  });
});

describe("RBAC", () => {
  const seller = (shopId: string): Grant => ({ role: "seller", organizationId: null, shopId });
  const supplier = (orgId: string): Grant => ({ role: "supplier_owner", organizationId: orgId, shopId: null });
  const g = (role: Grant["role"]): Grant => ({ role, organizationId: null, shopId: null });

  it("defines all ten roles with a permission list", () => {
    expect(ROLES).toHaveLength(10);
    for (const r of ROLES) expect(ROLE_PERMISSIONS[r].length).toBeGreaterThan(0);
  });
  it("keeps sellers inside their own shop", () => {
    expect(canAccessShop([seller("A")], "A", "seller.orders.manage")).toBe(true);
    expect(canAccessShop([seller("A")], "B", "seller.orders.manage")).toBe(false);
    expect(() => assertShopAccess([seller("A")], "B", "seller.finance.read")).toThrow(AccessDenied);
  });
  it("keeps suppliers inside their organisation", () => {
    expect(canAccessOrg([supplier("O1")], "O1", "supplier.products.manage")).toBe(true);
    expect(canAccessOrg([supplier("O1")], "O2", "supplier.products.manage")).toBe(false);
    expect(canAccessOrg([{ role: "warehouse_operator", organizationId: "O1", shopId: null }], "O1", "supplier.finance.read")).toBe(false);
  });
  it("does not give tenants staff permissions or staff tenant access", () => {
    expect(hasPermission([seller("A")], "admin.access")).toBe(false);
    expect(hasPermission([supplier("O1")], "payouts.approve")).toBe(false);
    expect(canAccessShop([g("super_admin")], "A", "seller.orders.manage")).toBe(false);
  });
  it("separates finance duties", () => {
    expect(hasPermission([g("platform_admin")], "payouts.approve")).toBe(false);
    expect(hasPermission([g("finance_officer")], "payouts.approve")).toBe(true);
    expect(hasPermission([g("support_officer")], "finance.read")).toBe(false);
    expect(hasPermission([g("customer")], "orders.read_all")).toBe(false);
  });
  it("requires MFA for admin and finance roles only", () => {
    expect(requiresMfa([g("super_admin")])).toBe(true);
    expect(requiresMfa([g("finance_officer")])).toBe(true);
    expect(requiresMfa([seller("A")])).toBe(false);
  });
  it("sends each role to its home", () => {
    expect(homeFor([g("support_officer")])).toBe("/admin");
    expect(homeFor([supplier("O")])).toBe("/supplier");
    expect(homeFor([seller("A")])).toBe("/seller");
    expect(homeFor([g("customer")])).toBe("/shop");
  });
});

describe("validation", () => {
  it("enforces password rules", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("onlyletterslong").success).toBe(false);
    expect(passwordSchema.safeParse("letters and 123").success).toBe(true);
  });
  it("accepts Sri Lankan mobiles only", () => {
    expect(phoneSchema.safeParse("077 123 4567").success).toBe(true);
    expect(phoneSchema.safeParse("+94771234567").success).toBe(true);
    expect(phoneSchema.safeParse("0112345678").success).toBe(false);
  });
  it("validates shop handles like the database does", () => {
    expect(handleSchema.safeParse("Nadee-Mart").data).toBe("nadee-mart");
    expect(handleSchema.safeParse("-bad").success).toBe(false);
    expect(handleSchema.safeParse("ab").success).toBe(false);
  });
  it("requires accepted terms", () => {
    const r = sellerSignupSchema.safeParse({ fullName: "A B", email: "a@b.lk", phone: "0771234567", password: "letters and 123", shopName: "Shop", handle: "shop-a", district: "Kandy", acceptTerms: false });
    expect(r.success).toBe(false);
  });
});
