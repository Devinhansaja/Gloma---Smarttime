# Implementation plan

Work happens on feature branches, never directly on `main`. Each phase ends with: typecheck → tests → production build → docs update → commit. Status per feature is tracked in `docs/IMPLEMENTATION_STATUS.md`.

## Architecture decisions (Phase 1)

| Decision | Choice | Why |
|---|---|---|
| Shape | Modular monolith inside the existing Next.js app | One deployable; modules in `src/server/<module>` can be split later |
| Database | PostgreSQL | Required; relational integrity for orders and money |
| ORM | **Drizzle ORM** + drizzle-kit | Plain SQL migrations, first-class support for both `node-postgres` (production) and **PGlite** (local, no install), transactions and row locks (`FOR UPDATE`) for inventory and ledger |
| Local database | PGlite (embedded PostgreSQL) | No PostgreSQL/Docker on this machine; same SQL as production |
| Validation | zod v4, server-side on every action and API route | Never trust the browser |
| Auth | Own session implementation on Node `crypto` (scrypt, SHA-256 token hashes, `timingSafeEqual`), database sessions, httpOnly cookies | Small and auditable; Lucia (the common library for this) was deprecated in 2025 and its authors now recommend exactly this approach. No third-party service needed. |
| Money | Integer **cents** (LKR × 100) in `bigint` columns; all calculations on the server | No floating-point errors |
| Time | `timestamptz` in UTC; displayed in Asia/Colombo | Consistent storage |
| Tests | Vitest (unit + integration on in-memory PGlite), Playwright (E2E, extends `scripts/qa-store.js`) | Real PostgreSQL behaviour in tests |
| Jobs / rate limits | PostgreSQL tables first; Redis adapter when needed | No extra service yet |

## Phases

### Phase 1: audit and foundation ← done (see IMPLEMENTATION_STATUS.md)
- [x] Repository audit, gap analysis (`docs/FEATURE_GAP_ANALYSIS.md`)
- [x] Development branch
- [x] Database layer: driver switch (PGlite / PostgreSQL), Drizzle schema, SQL migrations, migration runner
- [x] Identity schema: users, roles, permissions, user roles, organisations (supplier), shops, sessions, verification and reset tokens, login attempts, audit logs, dev email outbox
- [x] Auth service: register, verify email, sign in, sign out, password reset, session expiry and rotation, rate limits, account suspension, audit log
- [x] TOTP multi-factor authentication for staff roles (Super Admin, Platform Admin, Finance)
- [x] RBAC: 10 roles, permission matrix, resource scoping helpers (`requireUser`, `requirePermission`, `assertShopAccess`, `assertOrgAccess`)
- [x] Wire `/signin`, `/create-shop` (seller), `/seller` protection, sign-out
- [x] Dev seed (marked test data): super admin, seller, supplier
- [ ] `.env.example`, `docker-compose.yml`
- [x] Unit + integration tests (hashing, tokens, sessions, rate limit, RBAC, cross-tenant denial)
- [x] Docs: SYSTEM_ARCHITECTURE, DATABASE_SCHEMA, SECURITY, API_DOCUMENTATION, IMPLEMENTATION_STATUS, TEST_REPORT

### Phase 2: supplier and admin systems ← done (see IMPLEMENTATION_STATUS.md)
Supplier registration + verification statuses, admin review queue, supplier dashboard, product management with variants and images, approval queue, CSV import, price history, warehouses, inventory balances, admin portal shell (users, sellers, suppliers, products, categories, audit log).

### Phase 3: seller and marketplace ← done (see IMPLEMENTATION_STATUS.md)
Seller onboarding with approval, pricing engine (configurable fixed/% rules, Smart Price, permitted price range), Discover / My shop sourcing, storefront settings, `/shop` and `/s/[handle]` on the database.

### Phase 4: orders ← done (see IMPLEMENTATION_STATUS.md; the cart stays in the browser and is checked by the server, see FEATURE_GAP_ANALYSIS.md §5)
Server cart, idempotent checkout, manual orders, order state machine with event history, transactional stock reservation, fulfilment groups per supplier, supplier picking/packing queues.

### Phase 5: logistics ← done (see IMPLEMENTATION_STATUS.md; no courier API is connected: manual and CSV workflow plus a sandbox courier)
Courier adapter interface (manual, CSV, sandbox), shipments, waybills, tracking events, `/track`, delivery confirmation, failed delivery.

### Phase 6: finance
Payments model (COD first), double-entry ledger, COD reconciliation, settlements with hold periods, seller wallet derived from ledger, payout requests with maker-checker approval, bank export, numbered invoices and PDFs, commission rules.

### Phase 7: returns and integrations
Returns, inspection, refunds, warranty, liability allocation with ledger reversals; notifications centre + adapters; Shopify and WooCommerce interfaces with sandbox fixtures.

### Phase 8: QA and deployment preparation
Security review, full E2E suite including the acceptance scenario (§35 of the brief) and its failure variants, i18n (English, Sinhala, Tamil-ready), performance, production configuration, deployment docs.

## Approval needed from the owner

Paid services (hosted database, email/SMS, storage), production deployment, pushing to `main`, live payment or courier credentials, and the business-policy questions in `FEATURE_GAP_ANALYSIS.md` §5.
