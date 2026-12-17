import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  authorize,
  dashboardPassword,
  dashboardUser,
  safeNextPath,
} from "@/lib/auth";
import { cacheControlFor } from "@/lib/data/lead-list";

function withPrivateCache(response: NextResponse, pathname: string): NextResponse {
  const headers = cacheControlFor(pathname);
  if (!headers) return response;
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

function isDocument(request: NextRequest): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const accept = request.headers.get("accept") ?? "";
  if (request.headers.has("rsc") || accept.includes("text/x-component")) return false;
  return accept.includes("text/html");
}

export function proxy(request: NextRequest) {
  const decision = authorize({
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
    password: dashboardPassword(process.env),
    expectedUser: dashboardUser(process.env),
    authorization: request.headers.get("authorization"),
    sessionCookie: request.cookies.get(SESSION_COOKIE)?.value ?? null,
  });
  const path = request.nextUrl.pathname;

  if (decision === "unconfigured") {
    return new NextResponse("This dashboard is unavailable because DASHBOARD_PASSWORD is not set.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }

  if (decision === "allow") {
    if ((request.method === "GET" || request.method === "HEAD") && path === "/login") {
      return NextResponse.redirect(new URL(safeNextPath(request.nextUrl.searchParams.get("next")), request.url));
    }
    return withPrivateCache(NextResponse.next(), path);
  }

  if (path === "/login") return NextResponse.next();

  if (isDocument(request)) {
    const url = request.nextUrl.clone();
    const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", next);
    return withPrivateCache(NextResponse.redirect(url), path);
  }

  return withPrivateCache(new NextResponse(JSON.stringify({ error: "Authentication required." }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "www-authenticate": 'Basic realm="Agent Report", charset="UTF-8"',
      "cache-control": "no-store",
    },
  }), path);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
