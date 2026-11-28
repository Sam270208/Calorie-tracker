import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE, authToken, safeEqual } from "@/lib/auth";

// Password gate: runs before every page, server action and API route.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // These authenticate themselves: cron with CRON_SECRET, ingest with my Shortcut token.
  if (pathname === "/login" || pathname.startsWith("/api/cron/") || pathname.startsWith("/api/ingest/")) return NextResponse.next();

  const password = process.env.APP_PASSWORD;
  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  if (password && cookie && safeEqual(cookie, await authToken(password))) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // App icons and the manifest stay public so "Add to Home Screen" can fetch them.
  matcher: ["/((?!_next/static|_next/image|icon.svg|apple-icon.png|icon-192.png|icon-512.png|manifest.webmanifest).*)"],
};
