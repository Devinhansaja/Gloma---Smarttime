# Security

What Phases 1 to 3 implement, and what is still open. Report anything that looks wrong to the Smarttime owner before launch.

## Authentication

| Control | Implementation |
|---|---|
| Password storage | scrypt (N=2¹⁷, r=8, p=1, 16-byte salt, 64-byte key), parameters stored per hash, automatic rehash on sign-in if they change |
| Password policy | 10–128 characters, letters plus a number or symbol |
| Sessions | 256-bit random token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` and `__Host-` prefix in production). Database stores only its SHA-256. 30-day sliding expiry; 12 hours for staff |
| Account enumeration | Same message for unknown email and wrong password; equal hashing time (dummy hash); password reset and resend-verification answer the same either way |
| Rate limits | Sign-in: 30 per 15 min per IP, 5 failures per 15 min per account. Registration: 10 per hour per IP. Reset: 3 per hour per email, 10 per IP. Two-step codes: 5 per 15 min. Handle checks: 120 per minute |
| Email verification | Required before first sign-in; token 48 h, single use, hash stored; confirmed by a button (link scanners can't use it up) |
| Password reset | Token 1 h, single use; ends every session of the account |
| Suspension | Suspended or disabled accounts are rejected at sign-in and every request; suspension ends their sessions |
| Two-step verification | TOTP (RFC 6238) required for Super Admin, Platform Admin and Finance Officer; optional for others later. Secret encrypted with AES-256-GCM (`APP_ENCRYPTION_KEY`). Staff pages are unreachable until the code is verified for that session |
| Redirects | Post-sign-in `next` accepts same-site paths only (no open redirect) |
| CSRF | Server actions only accept same-origin POSTs (Next.js checks Origin); cookies are SameSite=Lax |

## Authorisation

- Permission matrix in `src/server/auth/rbac.ts`, reviewed with the code. Every protected layout calls `requirePermission`.
- Tenant isolation: seller grants are scoped to one shop, supplier grants to one organisation. Data loaders filter by the user's grants; staff are **not** implicitly members of tenant shops.
- Separation of duties: Platform Admin cannot approve or execute payouts; Support Officer cannot see finance.
- `proxy.ts` is only an optimistic check; the authoritative check is always on the server next to the data.

## Uploads and files (Phase 2)

| Control | Implementation |
|---|---|
| Type checks | By file content (magic bytes), never by name or browser MIME type: documents PDF / JPG / PNG; photos decoded by sharp |
| Photos | Re-encoded to WebP (max 2400 px edge, minimum 400 × 400), which strips EXIF / GPS metadata and any embedded payload |
| Sizes | Documents 10 MB, photos 15 MB, CSV 2 MB / 2000 rows; server-action body limit and `proxyClientMaxBodySize` 60 MB |
| Storage keys | Random, server-generated, validated against a strict pattern (no path traversal); written with exclusive create; original names kept only as display text after cleaning |
| Access | Verification documents are never public: owning organisation and supplier reviewers only, served as attachments with `nosniff`, every download audited. Product photos are public only after approval |
| CSV | Parsed as data only; formula-looking cells are not executed anywhere; import is one transaction |

## Inventory integrity

Stock changes are a single guarded UPDATE plus an append-only `stock_movements` row in one transaction; a trigger blocks UPDATE / DELETE / TRUNCATE on the ledger. Tested with concurrent removals.

## Prices and confidential figures (Phase 3)

- Smart Price, lowest allowed price and margins are computed on the server in integer cents. Seller prices from the browser are re-checked on every save and again whenever a page is shown; a price below the current minimum is never shown to shoppers.
- Supplier price, Smart Price and seller margins never reach shoppers: public pages build a separate `StoreItem` without them (tests check the HTML and React payload of `/shop`, a product page and a storefront). The Smart Price is added only for a signed-in seller who has finished sign-in.
- Pricing rules can be set only with `pricing.manage`; they are never edited, only ended and replaced, and every change is audited.
- A seller can read and change only their own shop's listings and settings; a suspended or closed shop cannot be changed and has no public page. Pending shops' logos and covers are visible only to their seller.
- Social links must be https addresses on facebook.com, instagram.com or tiktok.com (exact host or a sub-domain), so a storefront cannot link elsewhere under a social label. Contact links get `rel="noopener noreferrer nofollow"`.
- Shop images are re-encoded to WebP by sharp (metadata removed) with minimum sizes; product photo downloads are offered only for approved products.
- Forms keep what the person typed when the server returns errors, and still work without JavaScript.

## Orders (Phase 4)

- **Prices from the server only.** Checkout and manual orders send what the person saw; the server prices every line again from the database inside the order transaction and refuses the order if anything changed. All figures are integer cents and snapshotted on the order.
- **Confidential figures.** The customer's page and every shopper payload carry no supplier price, Smart Price or margin (checked by the e2e test on the HTML and React payload). Sellers see their Smart Price and earnings but never the supplier price; the admin order view needs `orders.read_all`, which no seller or supplier role has (a test covers a seller calling it directly).
- **Customer access.** The order page key is `HMAC(server secret, "order-access:" + checkout key)`, 32 characters; only its SHA-256 is stored. Pages with the key are `noindex` and send no referrer.
- **Idempotency.** A unique index on (checkout key, shop) makes a repeated or concurrent submission return the first order instead of a second one.
- **Stock.** Reservations and dispatch run in transactions with row locks; CHECK constraints keep `reserved ≤ on_hand`. Concurrent confirmations for the last unit: exactly one succeeds (tested).
- **Scope.** Sellers act only on their own shop's orders, suppliers only on their own organisation's parcels, and Smarttime's own orders only by staff with `orders.support`. Unknown or other people's orders are 404.
- **History.** `order_events` is append-only (database trigger). Delivery figure changes are audited.
- **Abuse.** Checkout: 20 orders per hour per network; cart quotes: 120 per hour.

## Logistics (Phase 5)

- **No invented integrations.** No courier API is called and no credentials are stored. The sandbox courier makes up `SBX` numbers locally, is labelled as a test everywhere, and is refused in production unless `ENABLE_SANDBOX_COURIER=true`.
- **`/track`.** Needs both the order number and the phone number given when ordering; every failure gives the same message, so the form can't be used to find out which order numbers exist. 20 tries per hour per network and 5 per order number. A match only redirects to the customer's existing private page.
- **What customers see.** Courier, waybill, latest status, place and time, and delivery. No costs, margins, courier notes, who recorded what, or internal history (checked by tests on the page and React payload).
- **Pickup lists** hold customer names, phones and addresses: suppliers get only their own parcels, staff need `orders.support`; both routes check two-step and log each download. Cells starting with `= + - @` are escaped so a spreadsheet can't run them as formulas.
- **Tracking history** (`courier_events`) is append-only by database trigger. CSV import is staff only, checked in full before anything is written, and capped at 1 MB / 2,000 rows.
- **Scope.** Suppliers book and update only their own organisation's parcels; sellers can read their orders' tracking but not change it.

## Audit

`audit_logs` records registrations, verification, sign-in success / failure / rate-limit / block, sign-out, password reset, status changes and two-step events, with IP and user agent. Phase 2 adds supplier registration, documents, submissions and decisions, product create / edit / photo / review / archive, price changes, imports, warehouses, stock adjustments, category changes, user and shop status changes, two-step resets and document downloads. Phase 3 adds pricing rules set and ended, listings added, changed (with old and new prices) and removed, and shop settings and image changes. Phase 4 adds delivery figure changes. Phase 5 adds couriers added and switched on / off, bookings and cancellations, tracking imports and pickup-list downloads; order changes are in the append-only `order_events` history. A database trigger blocks UPDATE, DELETE and TRUNCATE.

## Secrets

- `.env*` files are git-ignored; `.env.example` holds names only.
- Development test accounts exist only in `scripts/seed-dev.ts`, use the reserved `.test` domain, and the seed refuses to run in production.
- `/dev/outbox` returns 404 in production unless `ENABLE_DEV_TOOLS=true`.

## Open items (before launch)

1. Choose a hosted PostgreSQL and set `APP_ENCRYPTION_KEY` in production (owner decision).
2. Email provider for real verification / reset emails (credentials needed).
3. Recovery codes for lost authenticator devices (today an admin resets two-step from `/admin/users`).
4. Content-Security-Policy and other security headers review (Phase 8).
5. Google sign-in: interface planned; needs OAuth credentials.
6. Rate limits are PostgreSQL-backed; move to Redis if traffic requires it.
7. Durable file storage (S3-compatible) before production: Vercel's disk is not persistent (provider decision and credentials).
8. Malware scanning of uploaded documents (paid service decision).
9. Data-retention rules under the Personal Data Protection Act No. 9 of 2022 (business policy).
10. Real pricing rules and a price ceiling policy (business decision; the development rule is a labelled test value).
