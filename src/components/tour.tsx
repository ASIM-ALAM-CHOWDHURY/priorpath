"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_NOW } from "@/lib/clock";
import type { State } from "@/lib/types";
import { useStore } from "./store";
const has = (s: State, a: string, c = "case-walter") => s.audit_events.some((e) => e.action === a && e.correlation_id === c);
const STEPS: { t: string; see: string; href: string; done: (s: State) => boolean }[] = [
  { t: "Open Walter's order in the Inbox and click Read.", see: "4 of 4, coverage active, risk 10.", href: "/app/inbox?open=msg-walter", done: (s) => has(s, "proposal.created") },
  { t: "Click \"Payer connection down\", then \"Approve and submit\", then Retry.", see: "\"Not sent, draft kept\", then BMA-20417 due Mon Jan 18, 9:00 AM.", href: "/app/inbox?open=msg-walter", done: (s) => has(s, "submission.sent") },
  { t: "Click \"Receive again\".", see: "\"Already handled\".", href: "/app/inbox?open=msg-walter", done: (s) => has(s, "message.repeat_ignored") },
  { t: "Click \"Move clock 24 hours\".", see: "Leon at Level 1 with 1 hour left. Walter has 6 days.", href: "/app/deadlines", done: (s) => s.now > DEMO_NOW },
  { t: "Read the fax about Omar and approve the reply.", see: "\"Sent (simulated)\" with his therapy notes.", href: "/app/inbox?open=msg-omar", done: (s) => has(s, "reply.sent", "case-omar") },
  { t: "Open the audit trail and follow Walter's case.", see: "Six steps, with before and after values.", href: "/audit?q=Walter", done: () => false },
];
export function Tour() {
  const { s, ready, setOpen } = useStore(), [on, set] = useState(false);
  useEffect(() => { const q = new URLSearchParams(location.search).has("tour"); try { if (q) localStorage.setItem("priorpath-tour", "1"); set(q || localStorage.getItem("priorpath-tour") === "1"); } catch { set(q); } }, []);
  if (!on || !ready) return null; let i = STEPS.findIndex((x) => !x.done(s)); if (i < 0) i = STEPS.length - 1; const x = STEPS[i];
  return <section aria-label="Guided tour" className="mb-5 rounded-xl bg-navy p-4 text-white"><p className="num text-sm">Guided tour, step {i + 1} of {STEPS.length}</p><p className="mt-1 font-semibold">{x.t}</p><p className="text-sm">You should see: {x.see}</p>
    <div className="mt-3 flex flex-wrap gap-2"><Link className="btn" href={x.href} onClick={() => setOpen(new URLSearchParams(x.href.split("?")[1]).get("open"))}>Go there</Link><button className="btn !border-white !bg-transparent !text-white" onClick={() => { try { localStorage.removeItem("priorpath-tour"); } catch { /* storage blocked */ } set(false); }}>End tour</button></div></section>;
}
