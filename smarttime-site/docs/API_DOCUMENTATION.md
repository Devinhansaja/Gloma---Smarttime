# API documentation

No public JSON API yet. All writes go through **Next.js server actions** (same-origin POSTs made by the site's own forms). Each validates its input with zod on the server and returns form state or redirects. JSON route handlers for integrations (Shopify, WooCommerce, couriers, payment webhooks) come in later phases and will be listed here.

## Server actions (`src/server/auth/actions.ts`)

| Action | Input (form fields) | Result |
|---|---|---|
| `signInAction` | `email`, `password`, optional `next` | Sets session cookie → redirect to `next` or the role's home (`/admin`, `/supplier`, `/seller`, `/shop`); to `/signin/mfa` when two-step is due. Errors: `invalid`, `unverified`, `suspended`, `disabled`, `rate_limited` |
| `signOutAction` | — | Deletes the session → `/signin?signedout=1` |
| `registerSellerAction` | `fullName`, `email`, `phone`, `password`, `shopName`, `handle`, `district`, `acceptTerms` | Creates user, seller profile, shop and shop-scoped seller role in one transaction; emails a verification link → `/verify-email?sent=1`. Field errors: `email_taken`, `handle_taken`, validation messages |
| `checkHandleAction(handle)` | string | `{ ok, message }` (rate-limited) |
| `verifyEmailAction` | `token` | Activates the account → `/signin?verified=1` |
| `resendVerificationAction` | `email` | Always `{ done: true }` |
| `forgotPasswordAction` | `email` | Always `{ done: true }` |
| `resetPasswordAction` | `token`, `password`, `confirm` | Sets password, ends all sessions → `/signin?reset=1` |
| `verifyMfaAction` | `code` | Enables two-step on first use, marks the session verified → role home |

## Phase 2 server actions

All return form state (`ok`, `error`, field `errors`, optional `code`). Services check permissions themselves, so an action called with a forged form still fails without the right grant.

| Action | File | Permission | Notes |
|---|---|---|---|
| `registerSupplierAction` | `src/server/supplier/actions.ts` | public | Business name, registered name, registration no., district, address, owner details, password, terms → `/verify-email?sent=1` |
| `uploadDocumentAction`, `removeDocumentAction` | same | supplier owner of the organisation | Only while `pending_verification` or `rejected` |
| `submitApplicationAction` | same | supplier owner | Needs a business registration document |
| `reviewSupplierAction` | same | `suppliers.review` | `decision` ∈ approve, reject, suspend, reinstate; `reason` required for reject and suspend |
| `createProductAction`, `updateProductAction` | `src/server/catalog/actions.ts` | supplier member | `variants` is a JSON array of `{id?, sku, optionLabel, cost, weightGrams, active}`; prices in rupees, converted to cents on the server |
| `uploadProductImagesAction`, `removeProductImageAction`, `setCoverAction` | same | supplier member | Up to 10 photos, 15 MB each |
| `submitProductAction`, `archiveProductAction` | same | supplier member | Submit needs an approved supplier, category, description, active variant and photo |
| `reviewProductAction` | same | `products.review` | approve / reject (note required) |
| `importCsvAction` | same | supplier member | Returns `importErrors` (row, column, message) or a summary |
| `saveCategoryAction` | same | `categories.manage` | Create or edit |
| `saveWarehouseAction`, `adjustStockAction` | `src/server/inventory/actions.ts` | supplier owner, staff or warehouse operator | Note required for adjustment, damage and correction |
| `userStatusAction`, `resetMfaAction`, `reviewShopAction` | `src/server/admin/actions.ts` | `users.manage` / `sellers.review` | Reason required to suspend |

## Phase 3 server actions

| Action | File | Permission | Notes |
|---|---|---|---|
| `setRuleAction`, `endRuleAction` | `src/server/pricing/actions.ts` | `pricing.manage` | `scope`, `feeType`, `amount` (rupees or percent, up to 2 decimals), `categoryId` / `organizationId`, `minFee`, `maxFee`, `note`. Setting a rule ends the active rule for the same target |
| `addListingAction`, `updateListingAction` | `src/server/marketplace/actions.ts` | `seller.products.manage` on that shop | `prices` is JSON `[{variantId, price}]` in rupees, one per active option; every price is checked on the server against the Smart Price and supplier minimum (the browser's figures are never trusted). Update also takes `title`, `description`, `featured` |
| `removeListingAction` | same | same | Hides the product; adding it again restores the listing |
| `saveShopSettingsAction` | same | `seller.shop.manage` on that shop | Name, description, brand colour, contacts, social links, delivery and returns text |
| `uploadShopImageAction`, `removeShopImageAction` | same | same | `kind` ∈ logo (at least 200 × 200, cropped square 512) or cover (at least 1000 × 300, cropped 2400 × 800); JPEG, PNG or WebP, re-encoded to WebP |

## Phase 4 server actions (`src/server/orders/actions.ts`)

| Action | Who | What |
|---|---|---|
| `quoteCartAction(lines)` | Anyone | Prices `{variantId, shopId, qty}` lines from the database; returns current price, stock and a problem per line (unavailable, out of stock, not enough, price changed). Rate limit 120 per hour per network |
| `placeOrderAction(state, formData)` | Anyone | Fields: `lines` (JSON, with the prices the shopper saw), customer fields, `idempotencyKey`. Re-prices on the server; on a change returns `cart` (fresh quotes) and places nothing; on success returns `next` = `/orders/[key]`. Rate limit 20 per hour per network |
| `manualOrderAction(state, formData)` | Seller of the shop (`seller.orders.manage`) | `shopId`, `lines` (JSON `{variantId, qty, price}` in rupees), `channel`, customer fields, `sellerNote`, `idempotencyKey`. Returns `next` = `/seller/orders/[id]?created=1` |
| `orderAction(state, formData)` | Seller of the shop, or staff with `orders.support` | `orderId`, `op` ∈ confirm, cancel, hold, resume; `reason` (3+ characters) for cancel and hold |
| `groupAction(state, formData)` | Supplier staff of the parcel's organisation (`supplier.orders.fulfil`) | `groupId`, `step` ∈ start_picking, pack, ready, dispatch (only the next step is accepted) |
| `deliverySettingsAction(state, formData)` | `settings.manage` | `cost` and `charge` in rupees |

Service layer: `src/server/orders/service.ts` (`placeCheckout`, `createManualOrder`, `confirmOrder`, `cancelOrder`, `holdOrder`, `resumeOrder`, `advanceGroup`, reads for each portal); pure rules in `machine.ts` and `figures.ts`.

## Phase 5 server actions (`src/server/logistics/actions.ts`)

| Action | Who | What |
|---|---|---|
| `bookShipmentAction` | Supplier staff of the parcel's organisation (`supplier.orders.fulfil`) or `orders.support` | `groupId`, `providerId`, optional `trackingNumber` (the courier's waybill number; manual couriers only) |
| `cancelBookingAction` | Same | `shipmentId`, `reason` (3–300 characters); only before handover |
| `trackingAction` | Same | `shipmentId`, `status` ∈ in_transit, out_for_delivery, delivered, failed_attempt, returning; `occurredAt` (datetime-local, Sri Lankan time); optional `location`, `receivedBy`, `note`. A late, duplicate or refused update saves nothing and says why |
| `sandboxAction` | `orders.support`, sandbox enabled, sandbox shipment | `shipmentId`: the test courier's next simulated update |
| `importTrackingAction` | `orders.support` | `providerId`, `file` (CSV, ≤ 1 MB, ≤ 2,000 rows). Returns `importErrors` (row, message) and imports nothing, or a `summary` (applied, repeat scans, already recorded, late, refused) |
| `createCourierAction`, `courierActiveAction` | `couriers.manage` | Name, code, tracking page, phone, note; switch on or off |
| `trackLookupAction` | Anyone | `reference`, `phone`. Redirects to `/orders/[key]` on a match; otherwise one generic error. 20 per hour per network, 5 per order number |

Service layer: `src/server/logistics/service.ts` (`createProvider`, `setProviderActive`, `bookShipment`, `cancelBooking`, `recordTracking`, `sandboxAdvance`, `importTrackingCsv`, `manifestCsv`, `adminShipments`, `waybill`), `views.ts` (`orderShipments`), pure rules in `shipping.ts`, adapters in `couriers.ts`. Handover stays `groupAction` step `dispatch` (now needs a booking).

## Route handlers

| Route | Access | Response |
|---|---|---|
| `GET /media/products/[imageId]` | Public if the product is approved; otherwise the owning organisation and product reviewers | Original WebP; `[imageId].webp` a 1200 px copy, `[imageId]-sm.webp` a 600 px copy (made once and kept); `?download=1` as an attachment. `Cache-Control` public or private accordingly |
| `GET /media/shops/[shopId]/logo`, `/cover` | Public if the shop is approved; otherwise only its seller | WebP |
| `GET /sitemap.xml` | Public | Catalogue, approved shops and their products, from the database |
| `GET /media/documents/[documentId]` | Owning organisation and `suppliers.review`; 401 signed out, 403 otherwise | Original file as an attachment, `nosniff`; each download audited |
| `GET /supplier/products/import/template` | Supplier portal | CSV template |
| `GET /supplier/orders/manifest?provider=` | `supplier.orders.fulfil`, two-step done; own organisation's parcels | Pickup list CSV; audited. Signed out: redirect to sign-in; bad session 401; unknown courier 404 |
| `GET /admin/shipments/manifest?provider=` | `orders.support`, two-step done | Pickup list CSV for every supplier; audited |

## Pages

| Route | Access |
|---|---|
| `/signin`, `/signin/mfa`, `/create-shop`, `/verify-email`, `/forgot-password`, `/reset-password` | Public (MFA page needs a session) |
| `/seller/**` | `seller.access` |
| `/admin` | `admin.access` (+ two-step for admin and finance roles); audit table needs `audit.read` |
| `/supplier`, `/supplier/verification`, `/supplier/products/**`, `/supplier/inventory` | `supplier.access`; shows only the user's own organisation |
| `/supplier-signup` | Public |
| `/admin/suppliers`, `/admin/products`, `/admin/categories`, `/admin/sellers`, `/admin/users`, `/admin/audit-logs` | Staff with the matching permission (+ two-step) |
| `/shop`, `/shop/[slug]`, `/s/[handle]`, `/s/[handle]/[slug]` | Public; unknown products and unapproved shops are 404 |
| `/seller/products` (all products by default; `?tab=mine` for the reseller's own; `q`, `cat`, `sort`, `stock`), `/seller/shop` | `seller.access`, own shop only |
| `/admin/products/[id]`: approve with company prices, change prices | `products.review` (+ two-step) |
| `/checkout` | Public; closed until delivery figures are set |
| `/orders/[key]` | Anyone holding the key (the customer); noindex, no referrer |
| `/seller/orders`, `/seller/orders/[id]`, `/seller/orders/new` | `seller.orders.manage`, own shop only |
| `/supplier/orders` (`?tab=`), `/supplier/orders/[id]`, `/supplier/orders/[id]/slip` | `supplier.orders.fulfil`, own organisation's parcels only |
| `/admin/orders` (`?tab=`, `q`), `/admin/orders/[id]` | `orders.read_all` (+ two-step); actions need `orders.support` |
| `/supplier/orders/[id]/waybill` | `supplier.orders.fulfil`, own organisation; parcels with a live booking (404 otherwise) |
| `/admin/shipments` (`?tab=`, `q`, `courier`) | `orders.read_all` (+ two-step); import and pickup lists need `orders.support` |
| `/admin/couriers` | `couriers.manage` (+ two-step) |
| `/track` | Public |
| `/dev/outbox` | Development only |

## Service functions (for later API routes)

`src/server/auth/service.ts`: `registerSeller`, `verifyEmail`, `signIn`, `createSession`, `validateSession`, `invalidateSession`, `invalidateAllSessions`, `requestPasswordReset`, `resetPassword`, `setUserStatus`, `beginMfaEnrollment`, `verifyMfa`, `rateLimit`, `audit`, `queueEmail`. All take the database handle explicitly and return `Result` objects for expected failures.
