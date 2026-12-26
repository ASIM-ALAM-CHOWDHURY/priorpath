"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { fmtDT } from "@/lib/clock";
import { RISK_LABEL, ROLE_NAME, STATUS_LABEL } from "@/lib/labels";
import { level } from "@/lib/rules";
import type { Criterion, Role } from "@/lib/types";
import { useStore } from "./store";
import { Tour } from "./tour";

export const Tag = ({ tone = "plain", children }: { tone?: "ok" | "warn" | "red" | "plain"; children: ReactNode }) => <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-sm font-semibold ${{ ok: "bg-okbg text-ok", warn: "bg-warnbg text-warn", red: "bg-redbg text-red", plain: "bg-sky text-navy" }[tone]}`}>{children}</span>;
const ICON = { supported: "✓", waived: "–", unclear: "?", missing: "○", not_met: "✕" } as const;
export const toneOf = (st: Criterion["status"]) => (st === "supported" ? "ok" : st === "waived" ? "plain" : "warn");

/** The main visual: four rows, each with its status in words, a sign and the evidence found. */
export function Checklist({ items }: { items: Criterion[] }) {
  return <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line" aria-label="Evidence checklist">
    {items.map((c) => { const t = toneOf(c.status); return <li key={c.id} className="grid grid-cols-[2.75rem_1fr] bg-white">
      <span aria-hidden className={`flex items-center justify-center text-lg font-bold ${t === "ok" ? "bg-okbg text-ok" : t === "warn" ? "bg-warnbg text-warn" : "bg-sky text-navy"}`}>{ICON[c.status]}</span>
      <div className="p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-navy">{c.id} {c.label}</strong><Tag tone={t}>{STATUS_LABEL[c.status]}</Tag></div>
        <p className="mt-0.5">{c.detail}</p>{c.quotes.length > 0 && <p className="mt-1 text-sm text-mute">Note says: {c.quotes.map((q, i) => <span key={i}>{i > 0 && ", "}<mark>{q}</mark></span>)}</p>}</div></li>; })}
  </ul>;
}
export function RiskMeter({ risk }: { risk: number }) {
  return <div className="card"><div className="flex items-baseline justify-between gap-2"><h3>Denial risk</h3><p className="num text-xl font-bold text-navy">{risk} {level(risk)}</p></div>
    <div className="relative mt-2 h-2 rounded-full bg-sky" role="img" aria-label={`Risk ${risk} of 95, ${level(risk)}`}><div className="h-2 rounded-full bg-navy" style={{ width: `${risk}%` }} /></div>
    <p className="mt-2 text-sm text-mute">{RISK_LABEL}. 10 + 40 per missing or not met + 25 per unclear + 20 if out of network, up to 95.</p></div>;
}
export function Highlight({ text, quotes }: { text: string; quotes: string[] }) {
  const spans: [number, number][] = [], low = text.toLowerCase();
  for (const q of quotes) { const i = low.indexOf(q.toLowerCase()); if (i >= 0) spans.push([i, i + q.length]); }
  spans.sort((a, b) => a[0] - b[0]); const out: ReactNode[] = []; let at = 0;
  spans.forEach(([a, b], k) => { if (b <= at) return; a = Math.max(a, at); out.push(text.slice(at, a), <mark key={k}>{text.slice(a, b)}</mark>); at = b; }); out.push(text.slice(at));
  return <p className="whitespace-pre-wrap">{out}</p>;
}
export const Empty = ({ children }: { children: ReactNode }) => <div className="card border-dashed text-mute">{children}</div>;

export function Nav() {
  const path = usePathname(), L = [["/", "Home"], ["/app", "Open the app"], ["/features", "Features"], ["/docs", "Guides"]];
  return <header className="border-b border-line bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4"><Link href="/" className="flex min-h-11 items-center text-lg font-extrabold tracking-tight text-navy">PriorPath</Link>
    <nav aria-label="Site" className="flex flex-wrap gap-x-4">{L.slice(1).map(([h, t]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className="flex min-h-11 items-center font-semibold text-navy hover:underline aria-[current=page]:underline">{t}</Link>)}</nav></div></header>;
}
const FOOT: [string, [string, string][]][] = [["Product", [["/", "Home"], ["/app", "Today"], ["/features", "Features"], ["/docs", "Guides"], ["/launch", "Launch"]]], ["Try as", [["/demo-user", "Coordinator"], ["/demo-doctor", "Doctor"], ["/demo-admin", "Administrator"], ["/admin", "Admin controls"]]], ["Trust", [["/security", "Security"], ["/data", "Data"], ["/audit", "Audit"], ["/architecture", "Architecture"]]], ["Business", [["/presentation", "Presentation"], ["/pitchdeck", "Pitch deck"], ["/prompt", "Build prompt"]]]];
export function Footer() {
  return <footer className="mt-12 border-t border-line bg-white"><div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-4">{FOOT.map(([h, ls]) => <nav key={h} aria-label={h}><h2 className="text-base">{h}</h2><ul>{ls.map(([u, t]) => <li key={u}><a href={u} className="lnk">{t}</a></li>)}</ul></nav>)}</div>
    <p className="mx-auto max-w-6xl px-4 pb-8 text-sm text-mute">Sample data only. Every person, payer policy and reference is fictional. PriorPath supports paperwork. It does not decide coverage, diagnose or advise on treatment.</p></footer>;
}
export function Page({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) { return <><Nav /><main className="mx-auto max-w-6xl px-4 py-8"><h1>{title}</h1>{lead && <p className="mt-2 max-w-[65ch] text-lg text-mute">{lead}</p>}<div className="mt-6">{children}</div></main><Footer /></>; }

export function RolePicker() {
  const { role, setRole } = useStore();
  return <label className="flex items-center gap-2 text-sm"><span className="sr-only sm:not-sr-only">Working as</span><select className="field !w-auto" value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Working as">{(Object.keys(ROLE_NAME) as Role[]).map((r) => <option key={r} value={r}>{{ coordinator: "Maria, coordinator", doctor: "Dr. Raman, doctor", administrator: "Angela, administrator" }[r]}</option>)}</select></label>;
}
export function Toast() {
  const { toast } = useStore();
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex justify-center md:bottom-6">{toast && <p className={`max-w-lg rounded-lg border px-4 py-3 font-semibold shadow-lg ${toast.bad ? "border-warn bg-warnbg text-warn" : "border-navy bg-navy text-white"}`}>{toast.text}</p>}</div>;
}
const TABS = [["/app", "Today"], ["/app/inbox", "Inbox"], ["/app/requests", "Requests"], ["/app/deadlines", "Deadlines"], ["/app/appeals", "Appeals"]];
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), { s, ready, reset, loadError, setOpen } = useStore(), unread = s.messages.filter((m) => m.status === "unread").length;
  const item = (h: string, t: string, cls: string) => <Link key={h} href={h} onClick={() => setOpen(null)} aria-current={path === h ? "page" : undefined} className={cls}>{t}{t === "Inbox" && ready && unread > 0 && <span className="num ml-1 rounded bg-navy px-1.5 text-xs text-white" aria-label={`${unread} unread`}>{unread}</span>}</Link>;
  return <><div className="border-b border-line bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2"><Link href="/" className="flex min-h-11 items-center text-lg font-extrabold tracking-tight text-navy">PriorPath</Link><RolePicker />
      <div className="flex w-full items-center justify-between gap-2 text-sm"><p className="num min-w-0"><Tag>Sample data</Tag> <span className="inline-block">Demo clock: <strong>{ready ? fmtDT(s.now) : "loading"}</strong></span></p><button className="btn !px-3 text-sm" onClick={reset}>Reset</button></div></div></div>
    <div className="mx-auto max-w-6xl gap-6 px-4 pb-24 pt-5 md:grid md:grid-cols-[10rem_1fr] md:pb-10">
      <nav aria-label="App" className="hidden md:block"><ul className="sticky top-4 space-y-1">{TABS.map(([h, t]) => <li key={h}>{item(h, t, "flex min-h-11 items-center rounded-lg px-3 font-semibold text-navy hover:bg-sky aria-[current=page]:bg-sky aria-[current=page]:underline underline-offset-4")}</li>)}</ul></nav>
      <main className="min-w-0">{loadError && <p role="alert" className="mb-4 rounded-lg bg-warnbg p-3 text-warn">{loadError}</p>}<Tour />{ready ? children : <div role="status" className="space-y-3"><span className="sr-only">Loading</span>{[1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-sky" />)}</div>}</main></div>
    <Footer /><div className="h-16 md:hidden" />
    <nav aria-label="App, bottom bar" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white md:hidden">{TABS.map(([h, t]) => item(h, t, "flex min-h-14 items-center justify-center text-[13px] font-semibold text-navy aria-[current=page]:bg-sky aria-[current=page]:underline underline-offset-4"))}</nav></>;
}
export function Kb({ ids }: { ids: string[] }) {
  const { s } = useStore();
  return <details className="card"><summary className="flex min-h-11 items-center font-semibold text-navy">Rules used: {ids.join(", ")}</summary><ul className="mt-2 space-y-3">{ids.map((x) => { const [k, v] = x.split(" v"), e = s.kb_entries.find((y) => y.key === k && y.version === Number(v)); return <li key={x}><strong>{x} {e?.title}</strong><p>{e?.text ?? "This version is not on file."}</p></li>; })}</ul></details>;
}
export function Copy({ text }: { text: string }) { const [ok, set] = useState(false); useEffect(() => { if (ok) { const t = setTimeout(() => set(false), 2000); return () => clearTimeout(t); } }, [ok]); return <button className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => set(true), () => set(false))}>{ok ? "Copied" : "Copy"}</button>; }
