# Test report

Date: 4 Dec 2026 · Branch `feature/platform-phase-4` · Node 24.20, Next.js 16.5.0

| Suite | Command | Result |
|---|---|---|
| Typecheck | `npm run lint` (tsc --noEmit) | Pass |
| Unit (Phase 1–2 suites + pricing engine, store helpers, slugs, order rules) | `npm test` | 54 / 54 pass (15 order state machine, figures and input) |
| Integration (services on in-memory PostgreSQL / PGlite) | `npm test` | 82 / 82 pass (13 auth, 22 Phase 2, 24 Phase 3, 23 Phase 4) |
| End-to-end, Phase 1 | `npm run test:e2e` | 12 / 12 steps pass |
| End-to-end, Phase 2 | `npm run test:e2e` | 12 / 12 steps pass |
| End-to-end, Phase 3 (shopper, seller and admin in parallel browser contexts) | `npm run test:e2e` | 12 / 12 steps pass |
| End-to-end, Phase 4 (shopper, seller, supplier and admin) | `npm run test:e2e` | 10 / 10 steps pass |
| Store, seller and supplier visual QA (26 pages and states × 1440 px and 390 px, development data; places one test order) | `node scripts/qa-store.js http://localhost:3100 "" 1440,390` | 52 / 52: no horizontal overflow, no console errors |
| Production build | `npm run build` | Pass |

## What the Phase 4 tests cover

Unit: which order actions each status allows (no cancel after dispatch); parcels move one step at a time; the order status follows the least advanced parcel; the customer's four steps; the brief's acceptance figures (customer pays 4,000; supplier 2,000; margin 200; courier 350 → gross 1,800, estimated 1,450) and that the split adds up; margin once per unit and delivery once per parcel; Smarttime keeps the retail margin on its own orders; fractions, negative and below-Smart-Price figures refused; phone numbers normalised; addresses, districts, postal codes and manual channels validated.

Integration: ordering closed until delivery figures are set and only `settings.manage` can set them; the acceptance checkout with its stored financials; the same key returns the same order, including two submissions at once; changed price or stock refuses the order and returns fresh quotes; the customer view has no costs; other sellers, suppliers and shoppers cannot read or act on an order, and a seller cannot read the staff view; confirm reserves stock; a supplier sees only its own parcels; steps out of order refused; dispatch writes one stock movement and lowers on hand and reserved once; history in order and immutable (UPDATE and DELETE fail); a later pricing rule doesn't change a placed order; out of stock, then confirm after a restock; two confirmations for the last unit: exactly one wins; hold and resume; a two-supplier Smarttime order (retail margin, two parcels, delivery cost 700, aggregate status, no cancel after one parcel left); manual orders (lowest price, stock, idempotency, access, unapproved shop).

End-to-end: a shopper buys the kettle from the test shop (cash on delivery) and lands on the order page · the customer page has no confidential fields, is noindex, unknown keys are 404, the cart is cleared · the seller sees it to confirm with Rs 800 estimated earnings and no supplier price · confirming reserves the stock and the customer page follows · the supplier starts picking, packs, readies and dispatches, one step at a time, and the packing slip shows the reference and cash to collect · the stock history has the dispatch and the order can no longer be cancelled; the customer sees "On the way" · the seller adds a WhatsApp order for two kettles, is stopped below the lowest price, sees Rs 1,050 estimated before and after saving · staff see both orders with every figure · staff reject a bad delivery figure, then set Rs 400 and Rs 150 and checkout shows the new total · no uncaught page errors.

Fixed during testing: a seller could call the staff order view and see supplier prices (now staff only); the order status badge reused the cart-count class and was pushed off the card; the seller's WhatsApp button had no style.

## What the Phase 3 tests cover

Unit: the brief's worked example (supplier 1,800 + margin 200 = Smart Price 2,000; sold at 3,500 → margin 1,500, earnings 1,050 after 450 of example deductions) and the acceptance scenario (2,000 + 200 = 2,200); the margin is charged once; percentages round half up to the cent with lowest / highest limits; exact for large amounts; rule precedence; price checks against the Smart Price and supplier minimum; percent parsing; slugs.

Integration: no rule → no Smart Price and nothing can be added; only pricing managers set rules; global, category (inherited by sub-categories) and supplier rules in the right order; setting a rule ends the old one and keeps history; rule validation. Discover figures and access; prices below the lowest, missing prices and foreign options refused; the acceptance scenario (seller adds the watch at 4,000, margin 1,800); other sellers cannot see or change the listing; supplier minimum enforced; edits audited with old and new prices. Pending shop has no storefront until approved; the public item has the seller's price and no cost or Smart Price; a raised margin hides options priced below it and tells the seller, lowering it restores them; products sent back to review and suspended suppliers disappear; stock is on hand minus reserved; remove and add again; `/shop` sells only products with a suggested retail price; suspended shops disappear and cannot be edited; shop settings saved, social links restricted, access checked, pending shop images private.

End-to-end: `/shop` from the database with no Smart Price text or confidential fields in the payload and no seller toggle for shoppers · product page with Open Graph tags, WebP photo copy, 404 for unknown products · sample storefront with 8 products, 404 for unknown shops · seller Discover shows the Smart Price and refuses a price below it · product added at Rs 4,500 and shown in My shop and the storefront · title edited and featured · share links point to the seller's product page, photo download is an attachment · shop settings reject a disguised Facebook link, keep the typed values, then save and show contacts and policies · logo uploaded and served · product removed from the storefront · admin sets a rule in `/admin/pricing`, the seller's Smart Price follows · no uncaught page errors.

Fixed during testing: forms lost what the person typed when the server returned errors (React resets a form after its action); `ActionForm` now submits without that reset. On phones the My shop price table is now a list of labelled values.

## Phase 2 detail

| Suite | Result |
|---|---|
| Integration | 22 / 22 pass |
| End-to-end | 12 / 12 steps pass |
| Portal visual QA (`E2E_SHOTS=1 node tests/e2e/phase2-e2e.js`) | 28 / 28: no horizontal overflow |

## What the Phase 2 integration tests cover

Supplier registration creates an unverified owner with an organisation-scoped role; submission needs a registration certificate; suppliers cannot see each other's organisation, products, documents or stock; only reviewers decide, rejection needs a reason, decisions follow the status flow. Products: drafts start a price history; duplicate SKUs (any letter case) rejected within a supplier but allowed across suppliers; a photo is required before review; price-only changes stay approved and are recorded; content changes send an approved product back to review; an unapproved supplier can draft but not submit. Inventory: warehouse codes upper-cased and unique; adjustments write the ledger and never go below zero; concurrent removals never oversell; organisations cannot be mixed. CSV: template imports as one product with two variants and opening stock; every error reported with row numbers and nothing saved; missing columns explained. Admin: suspend with reason, never yourself; a Platform Admin cannot change a Super Admin; shops approved; audit log paged.

## Phase 2 end-to-end steps

Supplier sign-up (validation, `/become-a-supplier` redirect) · email confirmation, portal checklist · wrong document type refused, PDF accepted, application submitted · draft with variant and photo (too-small photo refused, served photo is WebP), submission blocked until approved · admin two-step setup and supplier approval · product submitted and approved by admin · warehouse, stock added, removal below zero refused, damage recorded · CSV import errors listed with row numbers, then valid file imported · another supplier gets 404 / 403 for this supplier's product, photo and document · admin categories, users, sellers, audit log · seller denied admin review pages · no uncaught page errors.

## Phase 1 detail

| Suite | Command | Result |
|---|---|---|
| Typecheck | `npm run lint` (tsc --noEmit) | Pass |
| Unit (crypto, TOTP RFC 6238 vectors, RBAC, validation) | `npm test` | 20 / 20 pass |
| Integration (auth service on in-memory PostgreSQL / PGlite) | `npm test` | 13 / 13 pass |
| End-to-end (real browser, own server + fresh database) | `npm run test:e2e` | 12 / 12 steps pass |
| Visual QA (22 page states × 1440 px and 390 px) | `node scripts/qa-store.js http://localhost:3100 "" 1440,390` | 44 / 44: no horizontal overflow, no console errors |
| Production build | `npm run build` | Pass (all routes compile; account pages are dynamic) |

### What the Phase 1 integration tests cover

Registration creates user, profile, shop and a shop-scoped role atomically; duplicate email, taken and reserved handles rejected; sign-in blocked until verification; verification link single use; identical error for wrong password and unknown email; only token hashes stored; session validation, expiry and sliding renewal; per-account rate limit; suspension ends sessions and blocks sign-in; password reset (unknown email sends nothing, single use, expiry, signs out everywhere, old password stops working); Super Admin forced through TOTP enrolment, secret encrypted at rest, wrong code rejected; audit events recorded and the audit table refuses UPDATE / DELETE.

### Phase 1 end-to-end steps

Protected-page redirect · 3-step seller registration with live handle check and validation · unverified sign-in blocked · email confirmation via dev outbox · generic wrong-password error · seller sign-in with httpOnly SameSite=Lax cookie · seller denied `/admin` and `/supplier` · sign-out ends session · password reset by email · Super Admin two-step setup (wrong code rejected, admin unreachable before it) · supplier owner lands in supplier portal and is denied the seller hub · no uncaught page errors.

## Not tested yet

All phases: 

PostgreSQL server (only PGlite was available on this machine; the same SQL migrations are used); load and concurrency beyond unique-constraint races; email delivery (no provider); Vercel deployment with a database. Admin order screens are covered by the e2e test but not by the visual QA screenshots (the QA script does not sign in as staff).
