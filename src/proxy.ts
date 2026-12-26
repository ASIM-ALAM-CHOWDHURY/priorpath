import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, cookieOptions, makeRole, readRole } from "@/lib/session";
import { Role } from "@/lib/types";
const DEMO: Record<string, Role> = { "/demo-user": "coordinator", "/demo-doctor": "doctor", "/demo-admin": "administrator" };
/** Demo routes set the signed role cookie; any /app page opened without one gets the coordinator. */
export function proxy(req: NextRequest) {
  const res = NextResponse.next(), path = req.nextUrl.pathname, asked = Role.safeParse(req.nextUrl.searchParams.get("as"));
  const prefetch = req.headers.has("next-router-prefetch") || req.headers.get("purpose") === "prefetch";
  const want = DEMO[path] ?? (asked.success ? asked.data : readRole(req.cookies.get(COOKIE)?.value) ? null : "coordinator");
  if (want && !prefetch) res.cookies.set(COOKIE, makeRole(want), cookieOptions);
  return res;
}
export const config = { matcher: ["/app/:path*", "/app", "/demo-user", "/demo-doctor", "/demo-admin"] };
