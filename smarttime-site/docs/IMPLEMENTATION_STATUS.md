# Implementation status

Legend: **Done** (built and tested) · **Partial** · **Not started** · **Blocked** (needs a decision or credentials). Nothing here is marked done without a passing test.

## Phase 1: foundation (branch `feature/platform-phase-1`)

| Feature | Status | Notes |
|---|---|---|
| Repository audit, gap analysis, plan | Done | `FEATURE_GAP_ANALYSIS.md`, `IMPLEMENTATION_PLAN.md` |
| Database layer (PGlite dev / PostgreSQL prod), migrations, migrate script | Done | PostgreSQL server path untested on this machine (none installed) |
| Identity schema, 10 roles, append-only audit log | Done | |
| Seller registration with unique handle, email verification | Done | Emails go to the dev outbox; no provider configured |
| Sign in / sign out, database sessions, sliding expiry | Done | |
| Password reset | Done | |
| Rate limits, account suspension | Done | Admin screen added in Phase 2 |
| TOTP two-step verification for staff | Done | Recovery codes not yet |
| RBAC + tenant isolation helpers | Done | |
| `/seller` protected, real account shown | Done | Hub data is still sample data (labelled) |
| `/admin` and `/supplier` portal shells | Done | Management screens added in Phase 2 |
| Dev seed (test accounts) | Done | `scripts/seed-dev.ts` |
| `.env.example`, `docker-compose.yml` | Done | |
| Unit, integration, E2E tests | Done | See `TEST_REPORT.md` |
| Google sign-in | Blocked | Needs OAuth credentials |
| Production database for Vercel | Blocked | Owner must choose a hosted PostgreSQL (paid service) |

## Phase 2: supplier and admin systems (branch `feature/platform-phase-2`)

| Feature | Status | Notes |
|---|---|---|
| Supplier sign-up (`/supplier-signup`, `/become-a-supplier`) | Done | Owner account + organisation + organisation-scoped role in one transaction; email verification as in Phase 1 |
| Verification documents (registration certificate, NIC, bank proof) | Done | PDF/JPG/PNG checked by content, 10 MB, max 20; editable only before submission or after rejection |
| Supplier status flow + admin review queue | Done | pending_verification → under_review → approved / rejected; approved ⇄ suspended; reason required to reject or suspend; owner emailed (dev outbox) |
| Supplier dashboard with getting-started checklist | Done | Orders and payments panels arrive in Phases 4 and 6 |
| Products with variants (SKU, option, supplier price, weight) | Done | SKU unique per supplier, case-insensitive; variants are turned off, never deleted |
| Product photos | Done | Up to 10, at least 400 × 400, re-encoded to WebP (max 2400 px, metadata removed), cover photo |
| Product approval queue | Done | draft → pending_review → approved / rejected → archived; content edits of an approved product send it back to review; price-only edits do not |
| Price history | Done | Every supplier price change recorded with who and when |
| CSV import | Done | All-or-nothing, every error listed with row number; template download; 2000 rows / 2 MB |
| Warehouses and inventory balances | Done | Append-only stock movement ledger; stock can never go below zero or below reserved |
| Admin: users (suspend, reactivate, reset two-step) | Done | Cannot act on yourself; only a Super Admin can change a Super Admin |
| Admin: sellers (approve / suspend shops), suppliers, products, categories, audit log | Done | Audit log is filterable and paginated |
| Protected media (`/media/products/*`, `/media/documents/*`) | Done | Documents: owner organisation and reviewers only, downloads audited |
| File storage | Partial | Local disk (`STORAGE_DIR`). An S3-compatible adapter needs credentials and a provider decision; Vercel's disk is not persistent |
| Supplier staff invitations | Not started | Owner only for now; planned with notifications |
| XLSX import | Not started | CSV only |
| Stock transfers between warehouses | Not started | Movement reasons exist; screen comes with fulfilment (Phase 4) |

## Phase 3: seller and marketplace (branch `feature/platform-phase-3`)

| Feature | Status | Notes |
|---|---|---|
| Seller onboarding with approval | Done | New shops start `pending_approval` in production (`SELLER_AUTO_APPROVE`, default off in production); a pending or suspended shop has no public storefront; admin approves in `/admin/sellers` |
| Pricing rules (`/admin/pricing`) | Done | Fixed rupees or percentage (with optional lowest / highest margin), per supplier, per category (inherited by sub-categories) or global; most specific wins. Rules are never edited: setting one ends the previous rule, so history is kept. All changes audited |
| Smart Price | Done | Supplier price + one margin, in integer cents, on the server only. No rule = no Smart Price = the product can't be sold |
| Permitted price range | Partial | Lowest = the higher of Smart Price and the supplier's lowest allowed price; enforced on save and again when shown. The upper bound is only a sanity ceiling (Rs 10,000,000) until Smarttime sets a policy |
| Discover | Done | Search, category filter, sort (newest, margin, price, stock), in-stock filter; shows Smart Price, suggested retail price and estimated margin |
| My shop | Done | Add with a price per option, edit prices, own title and description, feature, remove (kept for history, can be added again), problem notes (unavailable, not priced, price below the new lowest, out of stock) |
| Share and promote | Done | Product link in the seller's shop, copy link, WhatsApp, Facebook, copy description, download authorised photos (approved products only) |
| Availability sync | Done | Computed when read: stock = on hand − reserved in active warehouses; products that go back to review, archived products, suspended suppliers and prices below a raised minimum disappear from shops at once |
| Storefront settings (`/seller/shop`) | Done | Name, description, logo, cover, brand colour, phone, WhatsApp, email, Facebook / Instagram / TikTok links (https on those sites only), delivery and returns text, featured products |
| `/s/[handle]`, `/s/[handle]/[slug]` | Done | From the database, Open Graph and canonical tags, 404 for unknown or unapproved shops |
| `/shop`, `/shop/[slug]`, sitemap | Done | Smarttime's own catalogue: approved products with a suggested retail price at or above the lowest allowed, sold at that price |
| Confidential figures | Done | Supplier price, Smart Price and margins are never sent to shoppers (checked by tests on the HTML and React payload); the Seller view toggle and calculator show only for signed-in sellers |
| Product fields | Done | Slug, origin, warranty, returns, dispatch days, suggested retail and lowest allowed price per option (editor and CSV import) |
| Seller's own products | Not started | Removed the old browser-only feature; needs a policy decision (see `FEATURE_GAP_ANALYSIS.md` §5) |
| Order, payout and invoice pages in the seller hub | Partial | Orders are real since Phase 4; Overview, payouts and invoices are still sample data, labelled |
| Delivery fees | Not started | Shown as "Calculated when you order"; set in Phase 5 |

## Phase 4: orders (branch `feature/platform-phase-4`)

| Feature | Status | Notes |
|---|---|---|
| Checkout (`/checkout`) | Done | Cash on delivery only. The server prices every line again from the database and never trusts the browser's prices; if anything changed (price, stock, product withdrawn) the order is not placed and the cart is refreshed with the new figures. One order per seller, so a cart with products from two shops makes two orders. Rate limit: 20 orders per hour per network |
| Idempotent placement | Done | One key per checkout page (and per manual order form): pressing twice, retrying or two tabs give the same order. Enforced by a unique index on (key, shop) and tested with concurrent submissions |
| Customer order page (`/orders/[key]`) | Done | Reached with a private key derived from the checkout key (only a hash is stored). Shows progress, items, cash to pay and the seller's contact; no costs; not indexed, no referrer |
| Cart | Partial | Kept in the browser and checked by the server (quote on the checkout page, again when placing). A server-side cart from the plan is not built; see `FEATURE_GAP_ANALYSIS.md` §5 |
| Manual orders (`/seller/orders/new`) | Done | Facebook, WhatsApp, Instagram, TikTok, telephone, offline. Several products, selling price checked against the lowest allowed, live estimate of Smart Price, delivery cost and earnings (worked out again on the server), customer and delivery fields, seller note. Created confirmed with stock reserved in the same transaction; not created at all if stock is short |
| Order state machine | Done (to dispatch) | Pending confirmation → stock reserved → processing → packed → ready for dispatch → dispatched; exceptions: out of stock, on hold (resumes where it was), cancelled (before any dispatch). Payment status is separate (COD: to collect). In transit, delivered, returns and refunds come with Phases 5 and 7 |
| Event history | Done | Every change is an `order_events` row with who, when, from and to; a database trigger blocks UPDATE, DELETE and TRUNCATE |
| Stock reservation | Done | Reserved when the seller (or staff, for Smarttime's own orders) confirms, in one transaction with row locks, oldest-stock warehouses first; no overselling (tested with concurrent confirmations). Released on cancel; consumed on dispatch, which writes one `dispatch` stock movement, once |
| Fulfilment groups | Done | One parcel per supplier organisation, each with its own status, cash to collect and a dispatch target from the products' dispatch days. The order's status follows its least advanced parcel |
| Supplier queue (`/supplier/orders`) | Done | To pick, picking, packed, ready, dispatched; oldest and overdue first; strict one-step actions; parcel page with "report a problem" (puts the order on hold and tells the seller); printable packing slip with no prices except the cash to collect. A supplier sees only its own parcels |
| Seller orders (`/seller/orders`) | Done | Lists with counts and search; order page with confirm, hold, resume and cancel (with reason), money summary (no supplier price), parcels, history, WhatsApp message with the customer's order link. Nav badge counts orders to confirm |
| Admin orders (`/admin/orders`) | Done | All orders, Smarttime's own orders to confirm, every figure (supplier price, margins, seller earnings), reservations by warehouse, actions |
| Delivery figures (`/admin/pricing`) | Done | Courier cost per parcel and the customer's delivery charge per order, stored in `platform_settings`; ordering stays closed until both are set. The development seed sets Rs 350 and Rs 0 as labelled test values from the brief's example, not real figures |
| Order figures | Done | Snapshotted when placed (prices, Smart Price, supplier price, rule): sales = supplier price + Smarttime margin + retail margin + seller gross margin (database CHECK). Later rule changes don't touch placed orders |
| Notifications | Partial | New order (seller, supplier) and problem reported (seller) are written to the development outbox only; nothing is sent until a mail provider is configured |
| Couriers, delivery, payouts | Not started | Phases 5 and 6 |

## Phases 5–8

Not started. See `IMPLEMENTATION_PLAN.md`.

## How to run

```
npm install
npm run db:seed        # creates .data/dev-db with test accounts (stop the dev server first)
npm run dev            # http://localhost:3100
npm test               # unit + integration
npm run test:e2e       # browser end-to-end (needs a Chromium-based browser; BROWSER_PATH)
```
