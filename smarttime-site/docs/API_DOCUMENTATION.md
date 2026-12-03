# API documentation

Phase 1 exposes no public JSON API. All writes go through **Next.js server actions** (same-origin POSTs made by the site's own forms). Each validates its input with zod on the server and returns form state or redirects. JSON route handlers for integrations (Shopify, WooCommerce, couriers, payment webhooks) come in later phases and will be listed here.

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

## Pages

| Route | Access |
|---|---|
| `/signin`, `/signin/mfa`, `/create-shop`, `/verify-email`, `/forgot-password`, `/reset-password` | Public (MFA page needs a session) |
| `/seller/**` | `seller.access` |
| `/admin` | `admin.access` (+ two-step for admin and finance roles); audit table needs `audit.read` |
| `/supplier` | `supplier.access`; shows only the user's own organisations |
| `/dev/outbox` | Development only |

## Service functions (for later API routes)

`src/server/auth/service.ts`: `registerSeller`, `verifyEmail`, `signIn`, `createSession`, `validateSession`, `invalidateSession`, `invalidateAllSessions`, `requestPasswordReset`, `resetPassword`, `setUserStatus`, `beginMfaEnrollment`, `verifyMfa`, `rateLimit`, `audit`, `queueEmail`. All take the database handle explicitly and return `Result` objects for expected failures.
