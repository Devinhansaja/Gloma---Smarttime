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
| Company prices (`/admin/products/[id]`) | Done | Replaced the margin rules and the Pricing page (December 2026, at Smarttime's request). An admin approves a product only with a company price (what resellers pay; at least the supplier price) for every active variant, and may set the retail price on smarttime.lk (the supplier's suggestion is filled in). The review page shows a preview of the product as shoppers will see it. Prices can be changed later on the same page. A supplier raising their price above the company price sends the product back to review; once priced, the supplier's suggested retail no longer changes the retail price. Approvals and price changes are audited with the prices. Existing approved variants kept the price the old global rule gave them (migration `0010`) |
| Supplier dashboard (`/supplier`) | Done | Products added, approved, units sold (delivered), the supplier's earnings (their price × units) and what is on the way, by product |
| Reseller naming | Done | "Seller" is "Reseller" and "Smart Price" is "Company price" everywhere on screen; addresses (`/seller`, `/s/…`), roles and permissions keep their names. The reseller's Products page opens on every product as photo cards with the company price, suggested retail and estimated margin; added products get share buttons (copy link, WhatsApp, Facebook, Telegram, the phone's own share sheet) |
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
| Delivery fees | Partial | One delivery charge per order and one courier cost per parcel, set by staff (Phase 4); per-district rates are not built |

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
| Delivery figures (`/admin/couriers`) | Done | Courier cost per parcel and the customer's delivery charge per order, stored in `platform_settings`; ordering stays closed until both are set. The development seed sets Rs 350 and Rs 0 as labelled test values from the brief's example, not real figures |
| Order figures | Done | Snapshotted when placed (prices, Smart Price, supplier price, rule): sales = supplier price + Smarttime margin + retail margin + seller gross margin (database CHECK). Later rule changes don't touch placed orders |
| Notifications | Partial | New order (seller, supplier) and problem reported (seller) are written to the development outbox only; nothing is sent until a mail provider is configured |
| Couriers, delivery | Done in Phase 5 | See below |
| Payouts | Not started | Phase 6 |

## Phase 5: logistics (branch `feature/platform-phase-5`)

No courier company's system is connected and no courier API endpoint is used or invented. Couriers work through a manual workflow (waybill numbers typed in, updates typed in or imported from the courier's CSV report) and a clearly labelled sandbox courier for development.

| Feature | Status | Notes |
|---|---|---|
| Courier adapter interface (`src/server/logistics/couriers.ts`) | Done | `book()` gives the waybill number; `simulateNext()` only on the sandbox. Two adapters: **manual** (the courier's own waybill number, or Smarttime's `ST-XXXXXXXX-n` for the supplier's own rider) and **sandbox** (`SBX` + 10 digits, simulated in transit → out for delivery → delivered). An API adapter can be added per courier once official documentation and credentials exist |
| Courier accounts (`/admin/couriers`) | Done | Staff with `couriers.manage` add manual couriers (name, short code, https tracking page with `{tracking}`, phone, note) and switch them on or off; switching off stops new bookings only. No credentials are stored. The seed adds a sandbox courier and a manual test courier, both labelled |
| Sandbox courier | Done (development) | Refused in production unless `ENABLE_SANDBOX_COURIER=true`; marked "test only" on every screen and "TEST, NOT A REAL COURIER" on the waybill |
| Shipments and booking | Done | Supplier (or staff with `orders.support`) books a packed or ready parcel; one live shipment per parcel and one waybill number per courier (partial unique indexes); a booking can be cancelled with a reason until handover, then booked again |
| Waybill (`/supplier/orders/[id]/waybill`) | Done | Printable A6/A4: courier, waybill number, order and parcel, cash to collect, customer address and phone, sender. No barcode yet (needs each courier's barcode format) |
| Pickup lists (manifests) | Done | CSV per courier of booked parcels not yet handed over: supplier version (own parcels) and staff version (all). Spreadsheet-formula safe; every download audited |
| Handover | Done | "Handed to the courier" now needs a live booking; it dispatches the parcel, consumes the stock once (Phase 4) and starts the tracking history |
| Tracking events | Done | `courier_events` is append-only (database trigger). Sources: typed in, courier report (CSV), test courier, Smarttime. Duplicates are ignored; an update older than the latest one (to the minute) or one that doesn't fit the parcel's state is kept in the history but not applied |
| Tracking updates typed in | Done | In transit, out for delivery, delivered (with who received it), delivery attempt failed (counted), returning; time in Sri Lankan time |
| Courier CSV import (`/admin/shipments`) | Done | Staff only. Columns `tracking_number, status, occurred_at` (+ `location, note, received_by`); common status words (e.g. "undelivered", "RTS"); times as ISO with offset or `YYYY-MM-DD HH:MM` Sri Lankan time. Every row is checked first: any error and nothing is imported, with row numbers. Up to 2,000 rows and 1 MB. Re-importing the same report changes nothing |
| Delivery confirmation | Done | Delivered sets the parcel delivered; when every parcel is delivered the order is delivered and its payment status becomes "Cash collected" |
| Failed delivery | Done | Parcel and order show "Delivery failed"; the seller is asked to call the customer; the next attempt continues from there |
| Returning to the supplier | Partial | Recorded as a status (order "Coming back"); the return receipt, inspection and refunds are Phase 7 |
| Order lists | Done | Seller, supplier and admin tabs for on the way, problems (failed / returning) and delivered; admin Shipments page with waiting for pickup, on the way, problems, delivered, search by waybill or order number |
| `/track` | Done | Order number + the phone number given when ordering (or the second phone). One generic message for every mismatch; 20 tries per hour per network and 5 per order number. A match opens the customer's order page, which shows the courier, waybill (linked to the courier's tracking page when set), latest update and delivery; no costs, no courier notes, no internal history |
| Notifications | Partial | Seller is told (development outbox) when a parcel is dispatched, delivered, failed or returning. Customers have no message channel yet (SMS not configured); they see updates on their order page |
| COD collection and courier settlement reports | Not started | Phase 6 (finance) |
| Return shipments | Not started | Phase 7 |

## Smarttime approval, warehouse and alerts (December 2026, on `feature/platform-phase-6`)

| Feature | Status | Notes |
|---|---|---|
| Orders approved by Smarttime | Done | Every order (shop checkout, a reseller's manual order, Smarttime catalogue) waits as "Awaiting approval" until staff approve it in Admin > Orders. Resellers can no longer confirm orders; manual orders no longer reserve stock at once |
| Who ships each parcel | Done | On approval staff choose per parcel: **from Smarttime's warehouse to the courier** (only offered when the warehouse holds enough free stock) or **the supplier sends it through Smarttime**. Stock is reserved in the chosen place (`fulfilment_groups.source`) |
| Smarttime warehouse (`/admin/warehouse`) | Done | One warehouse with no supplier (code `SMARTTIME`). Staff record goods in and corrections (corrections need a note) from Admin > Catalogue; warehouse parcels have their own packing queue, packing slip, courier booking and waybill, all staff only |
| Admin alerts (`/admin/alerts`) | Done | A reseller sale: shop name and the reseller's profit. Any price different from the retail price: who raised or lowered it, per product, with the difference. Catalogue orders: an order to approve. Unread count in the menu |
| Admin catalogue (`/admin/catalogue`) | Done | Every product on sale as a card, like resellers see it, with supplier price, company price, retail price, Smarttime's margin, stock at the supplier and in Smarttime's warehouse. Filters: supplier, stock (in stock, low ≤ 5, out, in Smarttime's warehouse), search |
| Sign-up waits for approval | Done | Resellers and suppliers can sign up, but sign in only once Smarttime approves their shop or business; approving also confirms the account. Suppliers can be approved before sending documents and add documents afterwards |
| Accounts made by Smarttime (`/admin/users/new`) | Done | Staff create a reseller (with an approved shop) or a supplier (approved, with a main warehouse). A temporary password is shown once; the person must choose their own at first sign-in. Staff can issue a new temporary password from Users. Passwords are stored only as hashes: nobody, staff included, can read them |

## Phases 6–8

Phase 6 (finance) is paused. Phases 7–8 not started. See `IMPLEMENTATION_PLAN.md`.

## How to run

```
npm install
npm run db:seed        # creates .data/dev-db with test accounts (stop the dev server first)
npm run dev            # http://localhost:3100
npm test               # unit + integration
npm run test:e2e       # browser end-to-end (needs a Chromium-based browser; BROWSER_PATH)
```
