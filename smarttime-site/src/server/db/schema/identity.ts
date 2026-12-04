/**
 * Identity and access: users, roles, role assignments, organisations (suppliers),
 * seller profiles, shops, sessions, one-time tokens and rate limiting.
 * Money is never stored here. Timestamps are timestamptz (UTC).
 */
import { sql } from "drizzle-orm";
import {
  bigserial, boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

export const userStatus = pgEnum("user_status", ["pending_verification", "active", "suspended", "disabled"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(), // stored lower-cased and trimmed
  emailVerifiedAt: ts("email_verified_at"),
  passwordHash: text("password_hash"), // null for accounts that only use an external sign-in
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  status: userStatus("status").notNull().default("pending_verification"),
  suspendedReason: text("suspended_reason"),
  mfaSecretEnc: text("mfa_secret_enc"), // AES-256-GCM encrypted TOTP secret
  mfaEnabledAt: ts("mfa_enabled_at"),
  lastLoginAt: ts("last_login_at"),
  mustChangePassword: boolean("must_change_password").notNull().default(false), // set when Smarttime issues a temporary password
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex("users_email_uq").on(t.email),
  check("users_email_lower", sql`${t.email} = lower(${t.email})`),
]);

/** Role codes. The permission matrix lives in code (src/server/auth/rbac.ts) so it is reviewed with the code that enforces it. */
export const roles = pgTable("roles", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  staff: boolean("staff").notNull().default(false), // Smarttime staff: MFA required
});

export const orgStatus = pgEnum("org_status", ["pending_verification", "under_review", "approved", "rejected", "suspended"]);
export const orgKind = pgEnum("org_kind", ["supplier"]);

/** Supplier organisations (and later other business tenants). */
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: orgKind("kind").notNull().default("supplier"),
  name: text("name").notNull(),
  legalName: text("legal_name"),
  registrationNo: text("registration_no"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  district: text("district"),
  address: text("address"),
  status: orgStatus("status").notNull().default("pending_verification"),
  statusReason: text("status_reason"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: ts("reviewed_at"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("organizations_status_idx").on(t.status)]);

export const shopStatus = pgEnum("shop_status", ["pending_approval", "approved", "suspended", "closed"]);

export const sellerProfiles = pgTable("seller_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  businessName: text("business_name"),
  address: text("address"),
  district: text("district"),
  dateOfBirth: date("date_of_birth"),
  termsAcceptedAt: ts("terms_accepted_at").notNull(),
  termsVersion: text("terms_version").notNull(),
  createdAt: created(),
  updatedAt: updated(),
});

export const shops = pgTable("shops", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  handle: text("handle").notNull(), // lower-case, used in /s/[handle]
  status: shopStatus("status").notNull().default("pending_approval"),
  description: text("description"),
  // storefront settings (Phase 3)
  logoKey: text("logo_key"),
  coverKey: text("cover_key"),
  brandColor: text("brand_color"), // #rrggbb
  contactPhone: text("contact_phone"),
  contactEmail: text("contact_email"),
  whatsapp: text("whatsapp"),
  facebookUrl: text("facebook_url"),
  instagramUrl: text("instagram_url"),
  tiktokUrl: text("tiktok_url"),
  returnPolicy: text("return_policy"),
  deliveryPolicy: text("delivery_policy"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  check("shops_brand_color_format", sql`${t.brandColor} IS NULL OR ${t.brandColor} ~ '^#[0-9a-f]{6}$'`),
  uniqueIndex("shops_handle_uq").on(t.handle),
  index("shops_owner_idx").on(t.ownerUserId),
  check("shops_handle_format", sql`${t.handle} ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'`),
]);

/** A role granted to a user, optionally scoped to one organisation or one shop. */
export const userRoles = pgTable("user_roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().references(() => roles.code),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  shopId: uuid("shop_id").references(() => shops.id, { onDelete: "cascade" }),
  grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: created(),
}, (t) => [
  unique("user_roles_uq").on(t.userId, t.role, t.organizationId, t.shopId).nullsNotDistinct(),
  index("user_roles_user_idx").on(t.userId),
  check("user_roles_one_scope", sql`num_nonnulls(${t.organizationId}, ${t.shopId}) <= 1`),
]);

/** Database sessions. `id` is the SHA-256 of the cookie token, so a database leak does not reveal live tokens. */
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: created(),
  expiresAt: ts("expires_at").notNull(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  mfaVerifiedAt: ts("mfa_verified_at"),
  ip: text("ip"),
  userAgent: text("user_agent"),
}, (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)]);

export const tokenPurpose = pgEnum("token_purpose", ["email_verification", "password_reset"]);

/** One-time tokens (email verification, password reset). Only the SHA-256 hash is stored. */
export const authTokens = pgTable("auth_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: tokenPurpose("purpose").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: created(),
}, (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId, t.purpose)]);

/** Fixed-window rate-limit counters (PostgreSQL-backed; swap for Redis under heavy load). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").notNull(),
  windowStart: ts("window_start").notNull(),
  hits: integer("hits").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

/** Append-only audit trail. Updates and deletes are blocked by a trigger (see migration 0001). */
export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }), // users are disabled, never deleted, once audited
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  ip: text("ip"),
  userAgent: text("user_agent"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: created(),
}, (t) => [index("audit_logs_actor_idx").on(t.actorUserId, t.createdAt), index("audit_logs_target_idx").on(t.targetType, t.targetId)]);

/** Outgoing email. With no provider configured, messages stay here (development outbox) and are never sent. */
export const emailOutbox = pgTable("email_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  toAddress: text("to_address").notNull(),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  template: text("template").notNull(),
  provider: text("provider").notNull().default("dev-outbox"),
  sentAt: ts("sent_at"),
  error: text("error"),
  createdAt: created(),
}, (t) => [index("email_outbox_to_idx").on(t.toAddress, t.createdAt)]);
