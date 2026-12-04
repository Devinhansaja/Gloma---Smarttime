# System architecture

Status: Phase 1 (foundation). Later phases add modules in the same structure.

## Shape

A **modular monolith** inside the existing Next.js 16 app (`smarttime-site/`). One deployable; each business module lives in `src/server/<module>` and can be split out later if load requires it.

```
Browser ──► Next.js (App Router, React 19)
              ├─ src/proxy.ts            optimistic cookie check for /seller, /admin, /supplier
              ├─ src/app/**              pages (server components) + client components
              ├─ src/server/auth/actions.ts   server actions (the only write entry points in Phase 1)
              └─ src/server/**           domain code (no React), called by actions and pages
                     ├─ auth/            service, sessions, RBAC, TOTP, validation
                     ├─ db/              schema (Drizzle), open.ts (driver switch), client.ts (singleton)
                     └─ lib/             crypto helpers
                            │
                            ▼
                PostgreSQL  ── production: PostgreSQL 15+ via `pg` (DATABASE_URL=postgres://…)
                            ── development/tests: PGlite (PostgreSQL compiled to WASM, in-process)
```

## Layers and rules

| Layer | Location | Rule |
|---|---|---|
| Pages | `src/app` | Read data through server code; protected layouts call `requirePermission`. |
| Client components | `src/components` | Never trusted. Client-side validation is a convenience only. |
| Server actions | `src/server/*/actions.ts` | Validate input, call the service through `attempt()` (maps business errors to form state), set cookies, redirect. |
| Services | `src/server/{auth,supplier,catalog,inventory,admin,pricing,marketplace}/service.ts` | Framework-free functions taking the `db` handle and an `Actor` (user + grants); every function checks its own permission and tenant scope; tested directly. |
| Files | `src/server/lib/files.ts` | Storage adapter (`put` / `get` / `remove`) on local disk under `STORAGE_DIR`; image processing with sharp; document sniffing. |
| Media routes | `src/app/media/**` | Stream stored files after the same access checks as the pages. |
| Pricing engine | `src/server/pricing/engine.ts` | Pure integer-cent functions: rule resolution (supplier → category and its parents → global), Smart Price, lowest selling price, seller breakdown. No database, fully unit-tested. |
| Marketplace | `src/server/marketplace/` | `service.ts` loads sellable products (approved product and supplier, stock, Smart Price) and enforces listing rules; `views.ts` builds the public `StoreItem` without confidential figures; `pages.ts` feeds the store pages. |
| Logistics | `src/server/logistics/` | `couriers.ts` is the adapter interface (`book`, optional `simulateNext`) with the manual and sandbox adapters; a courier with an official API gets its own adapter later. `shipping.ts` holds the pure tracking rules (allowed moves, status words, time parsing); `service.ts` the transactions (booking, updates, CSV import, pickup lists); `views.ts` reads shipments for the order screens. Shipment changes update the parcel and order status in the same transaction through `syncOrder` in the order service. |
| RBAC | `src/server/auth/rbac.ts` | Pure functions: role → permissions, tenant scope checks. |
| Data | `src/server/db` | Drizzle schema, SQL migrations in `drizzle/`. |

## Request flow: protected page

1. `proxy.ts`: no session cookie → redirect to `/signin?next=…`. Otherwise refresh the cookie lifetime.
2. Layout calls `requirePermission(perm)` → `getAuth()` (cached per request) hashes the cookie token, loads the session + user + role grants, rejects expired sessions and non-active accounts, applies sliding expiry.
3. Users with pending two-step verification go to `/signin/mfa`; users without the permission go to their own home.
4. Tenant data is filtered by the user's grants (`sellerShops`, supplier organisation IDs).

## Existing front end

The landing page, Ledger store and seller hub are unchanged in design. The seller hub now requires a real session and shows the real account and shop; Since Phase 3 the store (`/shop`, `/s/[handle]`) and the seller's Products and My shop pages read the database; the cart keeps a snapshot of what was shown and the server re-prices it at checkout. Since Phase 4 checkout places real cash-on-delivery orders, and seller, supplier and admin order screens read the database (`src/server/orders/`: pure rules in `machine.ts` and `figures.ts`, transactions in `service.ts`, form endpoints in `actions.ts`). Since Phase 5 parcels are booked with couriers and tracked (`src/server/logistics/`), and customers can look up their order on `/track`. Seller Overview, payouts and invoices remain sample data (marked on screen) until Phase 6.

## Environments

| | Development | Tests | Production |
|---|---|---|---|
| Database | PGlite at `.data/dev-db` (auto-migrated) | PGlite in memory (Vitest) and `.data/e2e-db` (E2E) | PostgreSQL 15+, `npm run db:migrate` on deploy |
| Email | Dev outbox table, `/dev/outbox` | same | Provider adapter (not configured yet; needs credentials) |
| Encryption key | fixed dev key | fixed test key | `APP_ENCRYPTION_KEY` required |
| File storage | `.data/uploads` | `.data/e2e-uploads` | Needs an S3-compatible adapter (provider and credentials not chosen); local disk on Vercel is not persistent |

PGlite allows one process per data folder: stop `npm run dev` before `npm run db:seed`.

**Not yet decided (needs the owner):** the hosted production PostgreSQL provider. Vercel serverless functions cannot use PGlite on disk, so the deployed preview cannot use accounts until a database is chosen.
