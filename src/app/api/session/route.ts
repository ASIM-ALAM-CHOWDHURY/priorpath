import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { COOKIE, cookieOptions, makeRole, readRole } from "@/lib/session";
import { Role } from "@/lib/types";
export async function GET() { return NextResponse.json({ role: readRole((await cookies()).get(COOKIE)?.value) ?? null }, { headers: { "cache-control": "no-store" } }); }
/** Demo role switch. Public on purpose: every record is fictional and stays in the visitor's browser. */
export async function POST(req: Request) {
  const p = z.object({ role: Role }).strict().safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Unknown role" }, { status: 400 });
  const res = NextResponse.json({ role: p.data.role }); res.cookies.set(COOKIE, makeRole(p.data.role), cookieOptions); return res;
}
