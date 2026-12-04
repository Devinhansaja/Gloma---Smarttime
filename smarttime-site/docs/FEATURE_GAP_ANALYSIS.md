# Feature-gap analysis: Smarttime today vs. the target dropshipping platform

Audit date: 3 Dec 2026 · Branch: `feature/platform-phase-1` (from `main` @ `a47dfd2`)

## 1. What exists today

| Area | Current state | Data source |
|---|---|---|
| Landing page | Cinematic page, GSAP motion, 4K Pexels footage, FAQ, SEO, Lighthouse-tested | `src/config/site.ts` |
| Marketplace | `/shop` catalogue (category, origin, sort, search), `/shop/[slug]` product pages, cart drawer, COD checkout form | `src/store/data.ts` (19 sample products) |
| Seller storefront | `/s/[handle]` shows one fixed sample seller | sample + browser localStorage |
| Auth | `/signin`, `/create-shop`: forms only, nothing is checked or stored | none |
| Seller hub | `/seller` overview, orders kanban, products (add/edit own products, 10 × 5K photos), payouts, shop link, invoice | sample data + localStorage + IndexedDB |
| Admin, supplier, courier, finance | Not present (`/admin` redirects to the seller hub) | — |
| Backend | None: no database, no API, no server-side validation | — |
| Tests | Playwright-based QA scripts (`scripts/qa-store.js`, `qa-shots.js`): layout, overflow, console errors, UI flows | — |
| Deploy | Vercel preview (`smarttime-site.vercel.app`), noindex | — |

**Installed versions (checked):** Next.js 16.5.0, React 19.3.1, TypeScript 5.9, Node 24.20, npm 11.19.
**Local machine:** no PostgreSQL, Docker, WSL or Redis installed (see §4).

## 2. Gap by business area

Legend: **None** = nothing exists · **UI only** = screens exist on sample data · **Partial** = some real logic

| # | Target capability | Today | Gap | Phase |
|---|---|---|---|---|
| 1 | Real database, migrations, seed data | None | Full schema, migrations, test seed | 1 |
| 2 | Registration, login, logout, sessions | UI only | Server auth, hashing, sessions, cookies | 1 |
| 3 | Email verification, password reset | None | Token flows + email adapter (dev outbox until an email provider is configured) | 1 |
| 4 | Roles (10) + resource-level access | None | RBAC + tenant (organisation / shop) scoping | 1 |
| 5 | Rate limits, suspension, audit log | None | DB-backed limiter, account status, audit trail | 1 |
| 6 | Admin MFA, Google sign-in | None | TOTP for staff roles; Google awaits OAuth credentials | 1 / creds |
| 7 | Supplier registration + verification | None | Portal, statuses, admin review workflow, document upload | 2 |
| 8 | Supplier ERP (products, variants, inventory, warehouses, PO, GRN, adjustments, transfers, packing/dispatch, returns, payments, reports, staff) | None | Entire module | 2, 4, 5 |
| 9 | Product approval, bulk import, price history | None | Approval queue, CSV/XLSX import, history table | 2 |
| 10 | Admin portal (users, sellers, suppliers, products, orders, finance, settings, audit) | None | Entire module | 2 + every phase |
| 11 | Seller registration with handle, approval | UI only | Real multi-step flow, unique handles, onboarding status | 3 |
| 12 | Smart Price pricing engine (configurable rules, fixed/%) | UI only (hard-coded numbers) | Rules engine in minor units, server-only | 3 |
| 13 | Product sourcing (Discover / My shop, permitted prices, share, download photos) | UI only | Real catalogue, price bounds, availability sync | 3 |
| 14 | Seller storefronts (branding, policies, SEO) | UI only, one seller | Per-seller shops from DB, settings UI | 3 |
| 15 | Marketplace on real data (variants, stock, reviews, promotions) | UI only | DB-backed catalogue, variants, verified reviews | 3 |
| 16 | Cart + checkout creating real orders | UI only (nothing submitted) | Server cart, idempotent checkout, price snapshot | 4 |
| 17 | Manual orders (`/seller/orders/new`) | None | Form + server order creation, double-submit guard | 4 |
| 18 | Inventory engine (movements, reservations, no overselling) | None | Stock movements, transactional reservation, locking | 4 |
| 19 | Order state machine + event history, multi-supplier split | UI only (4 fixed statuses) | Strict transitions, fulfilment groups | 4 |
| 20 | Fulfilment (pick, pack, slip, dispatch) | None | Supplier queues + documents | 4–5 |
| 21 | Courier adapters, waybills, tracking, COD reports | Partial (Phase 5) | Done: adapter interface, manual + CSV + sandbox. Left: real courier APIs (need official documentation and credentials from the owner), waybill barcodes, COD collection and courier settlement reports (Phase 6), return shipments (Phase 7) | 5–7 |
| 22 | Public order tracking `/track` | Done (Phase 5) | Customer SMS / WhatsApp updates need a provider (not configured) | 5 / creds |
| 23 | Payments (COD first, gateways later, webhooks) | UI only | Payment model, idempotent signed webhooks | 6 |
| 24 | Double-entry ledger, seller wallet | None | Accounts, transactions, entries, derived balances | 6 |
| 25 | Settlements, payouts, approvals, bank export | UI only | Requests, batches, maker-checker approval | 6 |
| 26 | Invoices and documents (PDF, numbering) | UI only ("SAMPLE" invoice) | Numbered documents, PDF output | 6 |
| 27 | Returns, refunds, warranty, liability | None | Return workflow + ledger reversals | 7 |
| 28 | Subscriptions, commissions | None | Configurable plans and fee rules (no invented prices) | 6–7 |
| 29 | Shopify / WooCommerce | None | Integration interfaces + sandbox fixtures; live needs credentials | 7 |
| 30 | Notifications (in-app, email/SMS/WhatsApp adapters) | None | Notification centre + adapters | 7 |
| 31 | Sinhala / Tamil localisation | Partial (some Sinhala labels) | i18n architecture | 8 |
| 32 | Automated tests (unit, integration, E2E) | QA scripts only | Vitest + Playwright suites | every phase |

## 3. What is kept

The landing page, branding, footage, GSAP motion, the Ledger store design and its working components stay. Pages move from `src/store/data.ts` to the database phase by phase; the sample data becomes **development seed data** clearly marked as test data.

## 4. Environment blockers and decisions

| Item | Status | Decision |
|---|---|---|
| PostgreSQL on this machine | Not installed (no Docker, no WSL) | Local dev and tests use **PGlite** (PostgreSQL compiled to WASM, in-process, no install; 0.6.1 ships PostgreSQL 19). Production uses a normal PostgreSQL 15+ server via `DATABASE_URL`. Same SQL migrations for both. `docker-compose.yml` provided for machines with Docker. |
| Hosted production database | Not chosen | **Needs your decision** (paid service): e.g. Neon, Supabase or a managed PostgreSQL. |
| Redis / job queue | Not installed | Phase 1 rate limiting and jobs are PostgreSQL-backed; Redis adapter later if load requires it. |
| Email / SMS / WhatsApp provider | No credentials | Dev outbox (messages stored in the DB and viewable in development only). |
| Google OAuth | No credentials | Interface prepared; awaiting credentials. |
| Courier APIs, payment gateways | No credentials | Manual + CSV + clearly labelled sandbox adapters. |
| Object storage (S3-compatible) | No account | Local disk adapter in development; S3 adapter needs credentials. |

## 5. Business-policy questions for human review (before launch)

1. Platform margin / Smart Price rules per category (the prompt's example uses LKR 200; real values must come from Smarttime). The development database uses LKR 200 as a labelled test value; set the real rules in `/admin/pricing` before launch.
2. Who pays delivery: seller earnings, customer, or split? Delivery fee amounts per district.
3. Settlement hold period after delivery and minimum withdrawal amount.
4. Return liability rules (failed COD, damaged, wrong item) between supplier, seller, courier and platform.
5. Whether sellers may list their **own** stock or only supplier products. Phase 3 removed the old browser-only "Add new product" feature; a seller with stock can register as a supplier.
6. Seller-of-record for invoices and tax (VAT/SSCL registration of Smarttime and suppliers).
7. Data retention periods for customer addresses, NIC documents and bank details (Sri Lanka Personal Data Protection Act No. 9 of 2022).
8. Subscription plans and prices (none are invented here).
9. Highest price a seller may charge (today only a sanity ceiling of Rs 10,000,000 applies) and whether suppliers may set one.
10. Whether Smarttime's own catalogue (`/shop`) should sell only products whose supplier gave a suggested retail price (current rule), and at that price.
11. Delivery figures (Phase 4): today one courier cost per parcel (taken off the seller's estimated earnings) and one delivery charge per order paid by the customer. Real amounts, per-district rates, and who keeps the customer's delivery charge (now: added to the seller's earnings) need a decision. The development database uses Rs 350 / Rs 0 as labelled test values.
12. Cart (Phase 4): the plan said "server cart"; the cart stays in the browser and the server checks and re-prices it on the checkout page and again when placing. A saved server cart (across devices, for signed-in customers) can be added if wanted.
13. Storefront orders (Phase 4) reserve stock only when the seller confirms them after calling the customer, so a busy product can run out between ordering and confirming (the order then shows "Out of stock"). Reserving at placement instead would hold stock for orders that are never confirmed. Manual orders reserve at once.
14. Couriers (Phase 5): which courier companies Smarttime works with, their rates and contracts, and whether any offers an official API, are the owner's decision. Until then couriers are added by staff as manual couriers and updated by hand or from their CSV reports. Real couriers' names are not added to the code or seed.
15. Failed deliveries (Phase 5): how many attempts before a parcel is sent back, and who pays the return courier cost, need a policy (today any number of attempts is recorded and "returning" is set by hand or by the courier's report).
