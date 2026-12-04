# Test report

Date: 4 Dec 2026 · Branch `feature/platform-phase-2` · Node 24.20, Next.js 16.5.0

| Suite | Command | Result |
|---|---|---|
| Typecheck | `npm run lint` (tsc --noEmit) | Pass |
| Unit (crypto, TOTP RFC 6238 vectors, RBAC, validation, money, CSV, document sniffing) | `npm test` | 28 / 28 pass |
| Integration (services on in-memory PostgreSQL / PGlite) | `npm test` | 35 / 35 pass (13 auth, 22 Phase 2) |
| End-to-end, Phase 1 (real browser, own server + fresh database) | `npm run test:e2e` | 12 / 12 steps pass |
| End-to-end, Phase 2 (supplier and admin in parallel browser contexts) | `npm run test:e2e` | 12 / 12 steps pass |
| Portal visual QA (14 pages × 1440 px and 390 px, with E2E data) | `E2E_SHOTS=1 node tests/e2e/phase2-e2e.js` | 28 / 28: no horizontal overflow; screenshots saved locally to `docs/screenshots/portal` (git-ignored) |
| Production build | `npm run build` | Pass (all routes compile; portal pages are dynamic) |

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

PostgreSQL server (only PGlite was available on this machine; the same SQL migrations are used); load and concurrency beyond unique-constraint races; email delivery (no provider); Vercel deployment with a database.
