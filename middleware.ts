import { NextResponse, type NextRequest } from "next/server";

import {
  getSafeSiteAuthRedirectPath,
  isSitePasswordConfigured,
  SITE_AUTH_COOKIE_NAME,
  verifySiteAuthCookie
} from "@/lib/site-auth";

const PUBLIC_PATH_PREFIXES = ["/_next/static/", "/_vercel/"];
const PUBLIC_PATHS = new Set([
  "/api/cron/supabase-keepalive",
  "/api/jobs/monthly-real-estate-review",
  "/api/jobs/semiannual-real-estate-report",
  "/_next/image",
  "/favicon.ico",
  "/icon.png"
]);
function isPublicPath(pathname: string, method: string): boolean {
  if (pathname === "/login") {
    return true;
  }

  return (
    (method === "GET" || method === "HEAD") &&
    (PUBLIC_PATHS.has(pathname) || PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix)))
  );
}

function createLoginRedirect(request: NextRequest): NextResponse {
  const loginUrl = request.nextUrl.clone();
  const nextPath = getSafeSiteAuthRedirectPath(
    `${request.nextUrl.pathname}${request.nextUrl.search}`
  );

  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", nextPath);

  if (!isSitePasswordConfigured()) {
    loginUrl.searchParams.set("config", "missing");
  }

  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  if (isPublicPath(request.nextUrl.pathname, request.method)) {
    return NextResponse.next();
  }

  const cookieValue = request.cookies.get(SITE_AUTH_COOKIE_NAME)?.value;

  if (await verifySiteAuthCookie(cookieValue)) {
    return NextResponse.next();
  }

  return createLoginRedirect(request);
}

export const config = {
  matcher: "/:path*"
};
