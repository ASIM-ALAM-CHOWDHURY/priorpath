import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { COOKIE, readRole } from "@/lib/session";
/** Every administrator change calls this first. Only the signed cookie counts. */
export async function POST(req: Request) {
  const role = readRole((await cookies()).get(COOKIE)?.value);
  if (role !== "administrator") return NextResponse.json({ allowed: false, role, error: "Only the administrator can change this." }, { status: 403 });
  const p = z.object({ change: z.enum(["policy.change", "switch.change", "user.change"]) }).strict().safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ allowed: false, error: "Unknown change" }, { status: 400 });
  return NextResponse.json({ allowed: true, role });
}
