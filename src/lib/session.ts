/** Signed, HTTP-only role cookie. Server routes trust only this cookie, never a role sent in a request body. */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Role } from "./types";
export const COOKIE = "pp_role";
export const AI_COOKIE = "pp_ai";
export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 };
const g = globalThis as unknown as { __ppSecret?: string };
const secret = () => process.env.SESSION_SECRET || (g.__ppSecret ??= randomUUID() + randomUUID());
const mac = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");
export const sign = (v: string) => `${v}.${mac(v)}`;
export function verify(c?: string): string | null {
  if (!c) return null; const i = c.lastIndexOf("."); if (i < 1) return null;
  const a = Buffer.from(c.slice(i + 1)), b = Buffer.from(mac(c.slice(0, i)));
  return a.length === b.length && timingSafeEqual(a, b) ? c.slice(0, i) : null;
}
export const makeRole = (role: Role) => sign(`${role}|${Date.now() + 12 * 3600_000}`);
export function readRole(c?: string): Role | null {
  const v = verify(c); if (!v) return null; const [r, exp] = v.split("|");
  const p = Role.safeParse(r); return p.success && Number(exp) > Date.now() ? p.data : null;
}
