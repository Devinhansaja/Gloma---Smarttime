import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: no cookie → straight to sign-in. The real check (session in the database,
 * account status, role and MFA) happens in each protected layout and server action.
 * It also keeps the cookie alive while the user is active; the database decides when a session really ends.
 */
const COOKIE = process.env.NODE_ENV === "production" ? "__Host-st_session" : "st_session";
const COOKIE_DAYS = 30;

export function proxy(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/signin";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.cookies.set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
    maxAge: COOKIE_DAYS * 24 * 3600,
  });
  return res;
}

export const config = { matcher: ["/seller/:path*", "/admin/:path*", "/supplier/:path*"] };
