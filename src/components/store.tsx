"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyRead, contextFor, freshState, logRun, nameOf, Refused } from "@/lib/actions";
import { offlineRead, selectKb } from "@/lib/agent";
import { emergencyCheck } from "@/lib/parser";
import { redact } from "@/lib/redact";
import { latestKb } from "@/lib/rules";
import { purge } from "@/lib/seed";
import { Facts, State, type Actor, type Message, type Mode, type Role } from "@/lib/types";

const KEY = "priorpath-state-v3";
export type AiAnswer = { facts: Facts; mode: Mode; note: string };
type Ctx = { ready: boolean; s: State; role: Role; loadError: string | null; toast: { text: string; bad: boolean } | null; busy: string | null; openId: string | null;
  act: (fn: (s: State, role: Role) => State, ok?: string) => boolean; actAdmin: (change: string, fn: (s: State, role: Role) => State, ok?: string) => Promise<boolean>; setRole: (r: Role) => Promise<void>; reset: () => void;
  read: (id: string, as?: Actor) => Promise<void>; ask: (text: string, kind: Message["kind"], names: string[], docs: string[]) => Promise<AiAnswer>; say: (text: string, bad?: boolean) => void; replace: (s: State) => void; setOpen: (id: string | null) => void };
const C = createContext<Ctx | null>(null);
export const useStore = () => useContext(C)!;

export function Provider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>(freshState), [role, setR] = useState<Role>("coordinator"), [ready, setReady] = useState(false), [loadError, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<Ctx["toast"]>(null), [busy, setBusy] = useState<string | null>(null), [openId, setOpen] = useState<string | null>(null);
  const cur = useRef(s), tm = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useCallback((n: State) => { cur.current = n; set(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage full or blocked: keep working in memory */ } }, []);
  const say = useCallback((text: string, bad = false) => { setToast({ text, bad }); clearTimeout(tm.current); tm.current = setTimeout(() => setToast(null), 6000); }, []);
  useEffect(() => {
    const q = new URLSearchParams(location.search); let n = freshState();
    if (!q.has("fresh")) try { const raw = localStorage.getItem(KEY); if (raw) { const p = State.safeParse(JSON.parse(raw)); if (p.success) n = purge(p.data); else setErr("Saved sample data could not be read, so fresh data was loaded."); } } catch { setErr("This browser blocks storage. Changes last until you close the page."); }
    save(n); setOpen(q.get("open"));
    if (q.has("fresh") || q.has("as")) { ["fresh", "as"].forEach((k) => q.delete(k)); history.replaceState(history.state, "", location.pathname + (q.size ? "?" + q : "")); }
    fetch("/api/session").then((r) => r.json()).then((d) => { if (d.role) setR(d.role); }).catch(() => {}).finally(() => setReady(true));
    const sync = (e: StorageEvent) => { if (e.key === KEY && e.newValue) { const p = State.safeParse(JSON.parse(e.newValue)); if (p.success) { cur.current = p.data; set(p.data); } } };
    addEventListener("storage", sync); return () => removeEventListener("storage", sync);
  }, [save]);
  const fail = useCallback((e: unknown) => { if (e instanceof Refused) say(e.message, true); else { console.warn("action failed"); say("That did not work. Nothing was changed.", true); } return false; }, [say]);
  const act: Ctx["act"] = useCallback((fn, ok) => { try { save(fn(cur.current, role)); if (ok) say(ok); return true; } catch (e) { return fail(e); } }, [role, save, say, fail]);
  const actAdmin: Ctx["actAdmin"] = useCallback(async (change, fn, ok) => {
    try { const r = await fetch("/api/admin/authorize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ change }) }); if (!r.ok) { say((await r.json()).error ?? "Not allowed", true); return false; } } catch { say("The server did not answer. Nothing was changed.", true); return false; }
    return act(fn, ok);
  }, [act, say]);
  const setRole = useCallback(async (r: Role) => { const x = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: r }) }).catch(() => null); if (x?.ok) setR(r); else say("The role could not be changed. Please try again.", true); }, [say]);
  const reset = useCallback(() => { save(freshState()); setErr(null); say("Sample data and clock are restored."); }, [save, say]);
  const ask: Ctx["ask"] = useCallback(async (text, kind, names, docs) => {
    const st = cur.current, red = redact(text, names), sw = st.settings.switches, t0 = performance.now();
    const log = (f: Facts, mode: Mode, model: string, note: string, valid = true): AiAnswer => { save(logRun(cur.current, { redacted_input: red, output: JSON.stringify(f), mode, model, latency_ms: Math.round(performance.now() - t0), valid, note })); return { facts: f, mode, note }; };
    const off = (note: string, valid = true) => log(offlineRead(text, st.now).facts, "Offline AI", "rules parser", note, valid);
    if (emergencyCheck(text)) return off("Emergency words found by code before any AI call");
    if (!sw.ai) return off("AI is switched off"); if (sw.rules_only) return off("Rules only: no text left this browser");
    try {
      const r = await fetch("/api/ai", { method: "POST", signal: AbortSignal.timeout(10_000), headers: { "content-type": "application/json" }, body: JSON.stringify({ purpose: "read", knowledge: selectKb(kind).map((k) => { const e = latestKb(st, k); return `${k} v${e.version}: ${e.text}`; }), items: [{ id: "m", text: red, docs: docs.map((d) => redact(d, names)).slice(0, 3) }] }) });
      const d = await r.json(), p = Facts.safeParse(d.results?.m); if (r.ok && p.success) return log(p.data, "Live AI", d.model, "Passed all output checks"); return off(d.reason ?? "The AI answer was not usable", false);
    } catch { return off("The AI did not answer in time", false); }
  }, [save]);
  const read: Ctx["read"] = useCallback(async (id, as) => {
    setBusy(id);
    try { const { m, docs, patient_id } = contextFor(cur.current, id); const a = await ask(m.text, m.kind, [nameOf(cur.current, patient_id)], docs.map((d) => `${d.kind.replace("_", " ")} on file`)); save(applyRead(cur.current, as ?? role, id, a.facts, a.mode, a.mode === "Live AI")); } catch (e) { fail(e); } finally { setBusy(null); }
  }, [ask, role, save, fail]);
  const v = useMemo(() => ({ ready, s, role, loadError, toast, busy, openId, act, actAdmin, setRole, reset, read, ask, say, replace: save, setOpen }), [ready, s, role, loadError, toast, busy, openId, act, actAdmin, setRole, reset, read, ask, say, save]);
  return <C.Provider value={v}>{children}</C.Provider>;
}
