import "server-only";

/** Central place for server configuration. Every variable is documented in .env.example. */
export const isProduction = () => process.env.NODE_ENV === "production" && process.env.APP_ENV !== "development";

export function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set");
  return "pglite:.data/dev-db";
}

/** 32-byte key (base64) for encrypting secrets at rest, e.g. TOTP seeds. */
export function encryptionKey(): Buffer {
  const raw = process.env.APP_ENCRYPTION_KEY;
  if (raw) {
    const key = Buffer.from(raw, "base64");
    if (key.length !== 32) throw new Error("APP_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
    return key;
  }
  if (process.env.NODE_ENV === "production") throw new Error("APP_ENCRYPTION_KEY is not set");
  return Buffer.alloc(32, 7); // development-only fixed key; never used in production
}

export const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100").replace(/\/$/, "");

/** Seller shops go live without manual review when true (platform policy; default off in production). */
export const sellerAutoApprove = () => (process.env.SELLER_AUTO_APPROVE ?? (process.env.NODE_ENV === "production" ? "false" : "true")) === "true";

/** Development tools such as the email outbox viewer. Never on in production unless explicitly enabled. */
export const devToolsEnabled = () => process.env.NODE_ENV !== "production" || process.env.ENABLE_DEV_TOOLS === "true";
/** The test courier (generated waybill numbers, simulated tracking) is never offered in production unless switched on for a test deployment. */
export const sandboxCourierEnabled = () => process.env.NODE_ENV !== "production" || process.env.ENABLE_SANDBOX_COURIER === "true";
