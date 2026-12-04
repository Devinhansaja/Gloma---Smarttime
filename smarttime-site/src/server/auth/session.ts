import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../db/client";
import { hasPermission, homeFor, requiresMfa, type Permission } from "./rbac";
import { validateSession, type Ctx } from "./service";

/** `__Host-` cookies must be Secure and host-only; plain http://localhost cannot use them, so development uses a plain name. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-st_session" : "st_session";

export async function requestCtx(): Promise<Ctx> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim() || null;
  return { ip, userAgent: h.get("user-agent") };
}

/** Only callable from server actions and route handlers. */
export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in user for this request, or null. Cached per request. */
export const getAuth = cache(async () => {
  const token = await sessionToken();
  if (!token) return null;
  const db = await getDb();
  const v = await validateSession(db, token);
  if (!v) return null;
  const mfaPending = !v.session.mfaVerified && (!!v.user.mfaEnabledAt || requiresMfa(v.grants));
  return { ...v, mfaPending };
});
export type Auth = NonNullable<Awaited<ReturnType<typeof getAuth>>>;

/** Server components / actions: require a fully signed-in user (MFA done when needed). */
export async function requireUser(next?: string): Promise<Auth> {
  const auth = await getAuth();
  if (!auth) redirect(next ? `/signin?next=${encodeURIComponent(next)}` : "/signin");
  if (auth.mfaPending) redirect("/signin/mfa");
  if (auth.user.mustChangePassword) redirect("/change-password"); // signed in with a temporary password from Smarttime
  return auth;
}

/** Require a permission; users without it go to their own home page instead. */
export async function requirePermission(perm: Permission, next?: string): Promise<Auth> {
  const auth = await requireUser(next);
  if (!hasPermission(auth.grants, perm)) redirect(homeFor(auth.grants) === next ? "/" : homeFor(auth.grants));
  return auth;
}
