# Database schema

Source of truth: `src/server/db/schema/*.ts` (Drizzle). SQL migrations: `drizzle/`. Generate a migration after a schema change with `npm run db:generate`; never edit an applied migration.

Conventions: UUID primary keys (`gen_random_uuid()`), `timestamptz` in UTC (shown in Asia/Colombo), money (from Phase 3) in integer cents (`bigint`), lower-case emails and handles enforced by CHECK constraints.

## Migrations

| File | Content |
|---|---|
| `0000_identity.sql` | Identity tables below |
| `0001_roles_and_audit.sql` | Seeds the 10 roles; triggers that block UPDATE, DELETE and TRUNCATE on `audit_logs` |
| `0002_catalog_inventory.sql` | Catalogue and inventory tables below |
| `0003_stock_ledger.sql` | Triggers that block UPDATE, DELETE and TRUNCATE on `stock_movements` |

## Tables (Phase 1)

| Table | Purpose | Key constraints |
|---|---|---|
| `users` | Accounts | `email` unique, must be lower-case; `status` ∈ pending_verification, active, suspended, disabled; `password_hash` (scrypt); `mfa_secret_enc` (AES-256-GCM) |
| `roles` | The 10 role codes, `staff` flag | PK `code` |
| `user_roles` | Grants: user + role + optional scope | Unique (user, role, organisation, shop) with `NULLS NOT DISTINCT`; at most one of organisation / shop |
| `organizations` | Supplier tenants | `status` ∈ pending_verification, under_review, approved, rejected, suspended; reviewer + time |
| `seller_profiles` | Seller details, accepted terms version and time | PK = user |
| `shops` | Seller shops | `handle` unique, format `^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$`; `status` ∈ pending_approval, approved, suspended, closed |
| `sessions` | Sign-in sessions | PK = SHA-256 of the cookie token; `expires_at`, `last_seen_at`, `mfa_verified_at`, IP, user agent |
| `auth_tokens` | Email verification and password reset | Only the SHA-256 hash stored (unique); `expires_at`; `used_at` (single use) |
| `rate_limits` | Fixed-window counters | PK (key, window_start) |
| `audit_logs` | Append-only security and business events | Trigger blocks changes; actor FK is `RESTRICT` (accounts are disabled, never deleted, once audited) |
| `email_outbox` | Outgoing email (dev outbox until a provider is configured) | — |

## Tables (Phase 2)

Money columns are `bigint` integer cents (LKR). Every catalogue and stock row carries `organization_id` so tenant filters never need a join.

| Table | Purpose | Key constraints |
|---|---|---|
| `supplier_documents` | Verification files | `kind` ∈ business_registration, owner_nic, bank_proof, other; storage key, file name, MIME type, size, uploader |
| `categories` | Product categories (optional parent) | `slug` unique, `^[a-z0-9]+(-[a-z0-9]+)*$`; sort order; active flag |
| `products` | Supplier products | `status` ∈ draft, pending_review, approved, rejected, archived; review note, submitted / reviewed time and reviewer |
| `product_variants` | Sellable units | SKU unique per organisation on `upper(sku)`, format checked; `cost_cents > 0`; weight grams; active flag (never deleted) |
| `product_images` | Photos | Storage key, width, height, bytes, sort order (0 = cover) |
| `price_history` | Supplier price changes | Old and new cents, who, when, reason (create / edit / import) |
| `warehouses` | Supplier stock locations | Code unique per organisation, `^[A-Z0-9][A-Z0-9-]{0,15}$` |
| `inventory_balances` | Stock per variant and warehouse | PK (variant, warehouse); `on_hand >= 0`; `0 <= reserved <= on_hand` |
| `stock_movements` | Append-only stock ledger | `delta <> 0`; `reason` ∈ opening, receipt, adjustment, damage, correction, import, transfer_in, transfer_out; `balance_after`; trigger blocks changes |

Stock changes run one guarded `UPDATE … WHERE on_hand + delta >= reserved` and write the movement in the same transaction, so concurrent changes cannot oversell (covered by a concurrency test).

## Roles

`super_admin`, `platform_admin`, `finance_officer`, `support_officer` (staff), `supplier_owner`, `supplier_staff`, `warehouse_operator` (scoped to an organisation), `seller` (scoped to a shop), `customer`, `courier_operator`.

## Coming in later phases

Stock reservations, orders (orders, items with price snapshots, events, fulfilment groups), shipments, ledger (accounts, transactions, entries), payouts, returns, notifications. See `IMPLEMENTATION_PLAN.md`.
