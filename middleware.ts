import { NextRequest, NextResponse } from "next/server";

import { E2E_BYPASS_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/types/auth";

const APP_ROUTE_PREFIXES = ["/dashboard", "/track-sheet", "/students", "/companies", "/exports", "/settings"];

function isProtectedAppRoute(pathname: string): boolean {
  return APP_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isProtectedAppRoute(pathname)) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const bypassEnabled = process.env.E2E_AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production";
  const bypassCookie = bypassEnabled ? request.cookies.get(E2E_BYPASS_COOKIE_NAME)?.value : undefined;
  const isAuthenticated = Boolean(sessionCookie || bypassCookie);

  if (!isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Middleware runs at the edge, so session verification is delegated to a server route.
  const verifyResponse = await fetch(new URL("/api/auth/me", request.url), {
    method: "GET",
    headers: {
      cookie: [
        sessionCookie ? `${SESSION_COOKIE_NAME}=${sessionCookie}` : "",
        bypassCookie ? `${E2E_BYPASS_COOKIE_NAME}=${bypassCookie}` : ""
      ]
        .filter(Boolean)
        .join("; ")
    },
    cache: "no-store"
  });

  if (verifyResponse.ok) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/track-sheet/:path*",
    "/students/:path*",
    "/companies/:path*",
    "/exports/:path*",
    "/settings/:path*"
  ]
};
