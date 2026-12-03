# Test report

Date: 3 Dec 2026 · Branch `feature/platform-phase-1` · Node 24.20, Next.js 16.5.0

| Suite | Command | Result |
|---|---|---|
| Typecheck | `npm run lint` (tsc --noEmit) | Pass |
| Unit (crypto, TOTP RFC 6238 vectors, RBAC, validation) | `npm test` | 20 / 20 pass |
| Integration (auth service on in-memory PostgreSQL / PGlite) | `npm test` | 13 / 13 pass |
| End-to-end (real browser, own server + fresh database) | `npm run test:e2e` | 12 / 12 steps pass |
| Visual QA (22 page states × 1440 px and 390 px) | `node scripts/qa-store.js http://localhost:3100 "" 1440,390` | 44 / 44: no horizontal overflow, no console errors |
| Production build | `npm run build` | Pass (all routes compile; account pages are dynamic) |

## What the integration tests cover

Registration creates user, profile, shop and a shop-scoped role atomically; duplicate email, taken and reserved handles rejected; sign-in blocked until verification; verification link single use; identical error for wrong password and unknown email; only token hashes stored; session validation, expiry and sliding renewal; per-account rate limit; suspension ends sessions and blocks sign-in; password reset (unknown email sends nothing, single use, expiry, signs out everywhere, old password stops working); Super Admin forced through TOTP enrolment, secret encrypted at rest, wrong code rejected; audit events recorded and the audit table refuses UPDATE / DELETE.

## End-to-end steps

Protected-page redirect · 3-step seller registration with live handle check and validation · unverified sign-in blocked · email confirmation via dev outbox · generic wrong-password error · seller sign-in with httpOnly SameSite=Lax cookie · seller denied `/admin` and `/supplier` · sign-out ends session · password reset by email · Super Admin two-step setup (wrong code rejected, admin unreachable before it) · supplier owner lands in supplier portal and is denied the seller hub · no uncaught page errors.

## Not tested yet

PostgreSQL server (only PGlite was available on this machine; the same SQL migrations are used); load and concurrency beyond unique-constraint races; email delivery (no provider); Vercel deployment with a database.
