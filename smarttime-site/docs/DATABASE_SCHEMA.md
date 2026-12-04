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
| `0004_marketplace.sql` | Phase 3 tables and columns below. Adds `products.slug` as nullable, fills it from the name and id, then makes it NOT NULL, so existing rows migrate safely |
| `0005_orders.sql` | Phase 4 tables and enums below; adds `dispatch` to `movement_reason` |
| `0006_order_history.sql` | Triggers that block UPDATE, DELETE and TRUNCATE on `order_events` |
| `0007_logistics.sql` | Phase 5 tables and enums below; adds in_transit, out_for_delivery, delivered, delivery_failed and returning to `fulfilment_status`, and `fulfilment_groups.delivered_at` |
| `0008_tracking_history.sql` | Triggers that block UPDATE, DELETE and TRUNCATE on `courier_events` |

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

## Tables and columns (Phase 3)

| Table / column | Purpose | Key constraints |
|---|---|---|
| `pricing_rules` | Smart Price margins | `scope` ∈ global, category, supplier with the matching target id; `fee_type` ∈ fixed (`fixed_cents >= 0`) or percent (`percent_bp` 0–10000, optional `min_fee_cents` ≤ `max_fee_cents`); `starts_at`, `ended_at` (after start), creator, ender. Partial unique index: one active rule per target. Rules are ended, never edited or deleted |
| `shop_listings` | A product in a seller's shop | Unique (shop, product); own `title`, `description`, `featured`; `removed_at` (removal keeps the row); FKs `RESTRICT` |
| `listing_prices` | Seller's price per option | PK (listing, variant); `price_cents > 0`; cascades with the listing |
| `products.slug`, `origin`, `warranty`, `return_policy`, `dispatch_days` | Public page address and product facts | `slug` unique, `^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$`, never changes after creation; `origin` ∈ imported, local, branded; `dispatch_days` 0–60 |
| `product_variants.recommended_cents`, `min_price_cents` | Retail price on smarttime.lk (the supplier's suggestion until an admin sets it) and lowest allowed price | Both optional, > 0; checked on save: at or above the supplier price, lowest ≤ suggested |
| `product_variants.smart_cents` | Company price: what resellers pay Smarttime, set by an admin when approving (migration `0010`) | Optional, > 0; at or above the supplier price when set. `pricing_rules` is no longer used for new prices and is kept for orders placed under it |
| `product_images.tint` | Background colour behind the photo | Computed from the photo |
| `shops.logo_key`, `cover_key`, `brand_color`, `contact_phone`, `contact_email`, `whatsapp`, `facebook_url`, `instagram_url`, `tiktok_url`, `return_policy`, `delivery_policy` | Storefront settings | `brand_color` `^#[0-9a-f]{6}$`; links validated in the service (https on the named site only) |

Smart Price, the lowest allowed price and availability are computed when read, never stored, so a rule change or a stock change applies at once.

## Tables (Phase 4)

| Table | Purpose | Key constraints |
|---|---|---|
| `orders` | One order per seller (or one Smarttime order) | `reference` `^ST-[0-9A-Z]{8}$` unique; `channel` ∈ marketplace, shop, facebook, whatsapp, instagram, tiktok, phone, offline, and `channel = 'marketplace'` exactly when `shop_id` is null; `status` (order_status, the brief's full list) and `payment_status` (separate enum); `held_from` set exactly when on hold; `total_cents = items_cents + delivery_charge_cents`, COD between 0 and total; unique (`idempotency_key`, `shop_id`) NULLS NOT DISTINCT; `access_token_hash` (SHA-256 of the customer's key) unique |
| `fulfilment_groups` | One parcel per supplier organisation | Unique (order, organisation) and (order, number); own status (pending → stock_reserved → processing → packed → ready_for_dispatch → dispatched, or cancelled), COD amount, `due_by` and a timestamp per step |
| `order_items` | Lines with a snapshot | `unit_price_cents ≥ unit_smart_cents ≥ unit_cost_cents > 0`, `qty` 1–100, the pricing rule used, product name, option and SKU as sold |
| `order_financials` | Money view at placement (one row per order) | `sales = supplier cost + platform margin + retail margin + seller gross`; delivery cost, delivery charge and seller estimated earnings |
| `stock_reservations` | Stock held for an order line in one warehouse | `qty > 0`; status active / released / consumed, `closed_at` set exactly when not active |
| `order_events` | Immutable history | bigserial id; order, kind, from / to status, actor, note, time. Append-only (trigger in `0006`) |
| `platform_settings` | Key → JSON value set by staff | `delivery.cost_cents`, `delivery.customer_charge_cents`; who changed it and when (also audited) |

## Tables (Phase 5)

| Table | Purpose | Key constraints |
|---|---|---|
| `courier_providers` | Couriers parcels are booked with | `code` unique `^[a-z0-9][a-z0-9-]{1,39}$`; `kind` ∈ manual, sandbox; `tracking_url` `^https://[^[:space:]]+$` containing `{tracking}`; `active`. No credentials |
| `shipments` | One booking of a parcel with a courier | `tracking_number` `^[A-Z0-9][A-Z0-9-]{3,39}$`; `status` ∈ booked, dispatched, in_transit, out_for_delivery, delivered, failed_attempt, returning, cancelled; one non-cancelled shipment per parcel and one non-cancelled waybill number per courier (partial unique indexes); `cancelled_at` set exactly when cancelled; COD amount, failed attempts, received by, a time per step, `last_event_at` |
| `courier_events` | Immutable tracking history | bigserial id; shipment, status, time it happened, location, note, source (manual, csv, sandbox, system), `applied` (false when late or not fitting), actor. Unique (shipment, `dedupe_key`) so a repeated report adds nothing. Append-only (trigger in `0008`) |

## Roles

`super_admin`, `platform_admin`, `finance_officer`, `support_officer` (staff), `supplier_owner`, `supplier_staff`, `warehouse_operator` (scoped to an organisation), `seller` (scoped to a shop), `customer`, `courier_operator`.

## Coming in later phases

Ledger (accounts, transactions, entries), payouts, returns, notifications. See `IMPLEMENTATION_PLAN.md`.
