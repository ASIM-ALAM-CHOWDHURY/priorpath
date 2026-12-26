import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** Says whether keys are set, never what they are. */
export function GET() { return NextResponse.json({ ok: true, liveAiConfigured: !!process.env.GROQ_API_KEY, sessionSecretConfigured: !!process.env.SESSION_SECRET }); }
