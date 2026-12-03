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
| Rate limits, account suspension | Done | Suspension has a service function; the admin screen for it is Phase 2 |
| TOTP two-step verification for staff | Done | Recovery codes not yet |
| RBAC + tenant isolation helpers | Done | |
| `/seller` protected, real account shown | Done | Hub data is still sample data (labelled) |
| `/admin` and `/supplier` portal shells | Partial | Overview pages only; management screens are Phase 2 |
| Dev seed (test accounts) | Done | `scripts/seed-dev.ts` |
| `.env.example`, `docker-compose.yml` | Done | |
| Unit, integration, E2E tests | Done | See `TEST_REPORT.md` |
| Google sign-in | Blocked | Needs OAuth credentials |
| Production database for Vercel | Blocked | Owner must choose a hosted PostgreSQL (paid service) |

## Phases 2–8

Not started. See `IMPLEMENTATION_PLAN.md`.

## How to run

```
npm install
npm run db:seed        # creates .data/dev-db with test accounts (stop the dev server first)
npm run dev            # http://localhost:3100
npm test               # unit + integration
npm run test:e2e       # browser end-to-end (needs a Chromium-based browser; BROWSER_PATH)
```
