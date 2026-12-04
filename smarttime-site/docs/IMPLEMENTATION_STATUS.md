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
| Order, payout and invoice pages in the seller hub | Partial | Still sample data, labelled; real orders arrive in Phase 4 |
| Delivery fees | Not started | Shown as "Calculated when you order"; set in Phase 5 |

## Phases 4–8

Not started. See `IMPLEMENTATION_PLAN.md`.

## How to run

```
npm install
npm run db:seed        # creates .data/dev-db with test accounts (stop the dev server first)
npm run dev            # http://localhost:3100
npm test               # unit + integration
npm run test:e2e       # browser end-to-end (needs a Chromium-based browser; BROWSER_PATH)
```
