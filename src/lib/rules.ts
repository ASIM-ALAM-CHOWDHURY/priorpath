/** Rules Agent: plain code, no language model. Sets statuses, risk, due time and reasons. */
import { CRITERIA } from "./labels";
import { DAY, HOUR, addBusinessDays, addDays, addMonths, daysBetween, fmtD, fmtDT, fmtLong, houston, isoDate } from "./clock";
import type { Criterion, Doc, Facts, Reply, Request, State } from "./types";

export type Policy = { min_weeks: number; therapy_months: number; xray_days: number; standard_days: number; expedited_hours: number; version: number };
export const latestKb = (s: State, key: string) => s.kb_entries.filter((k) => k.key === key).sort((a, b) => b.version - a.version)[0];
export function policy(s: State): Policy {
  const p = latestKb(s, "KB-2"), c = latestKb(s, "KB-3");
  return { ...(p.values as { min_weeks: number; therapy_months: number; xray_days: number }), ...(c.values as { standard_days: number; expedited_hours: number }), version: p.version };
}
export const wholeWeeks = (a: string, b: string) => Math.floor(daysBetween(a, b) / 7);

export function criteria(f: Facts, p: Policy, now: number, expedited = false): Criterion[] {
  const today = isoDate(now), since = addMonths(today, -p.therapy_months);
  const q = (...k: string[]) => f.evidence.filter((e) => k.includes(e.field)).map((e) => e.quote);
  const mk = (id: Criterion["id"], status: Criterion["status"], detail: string, quotes: string[]): Criterion => ({ id, label: CRITERIA[id], status, detail, quotes });
  let c1: Criterion;
  if (f.therapy === "dated" && f.start && f.end && f.end >= f.start) {
    const from = f.start < since ? since : f.start, w = f.end < since ? 0 : wholeWeeks(from, f.end);
    c1 = mk("C1", w >= p.min_weeks ? "supported" : "not_met", w >= p.min_weeks ? `${w} weeks, ${fmtD(f.start).slice(4)} to ${fmtD(f.end).slice(4)}` : `${w} of ${p.min_weeks} weeks`, q("therapy"));
  } else if (f.therapy === "weeks" && f.weeks !== null) c1 = mk("C1", f.weeks >= p.min_weeks ? "supported" : "not_met", f.weeks >= p.min_weeks ? `${f.weeks} weeks, as stated` : `${f.weeks} of ${p.min_weeks} weeks`, q("therapy"));
  else if (f.therapy === "none") c1 = mk("C1", "missing", "Therapy not mentioned", []);
  else c1 = mk("C1", "unclear", "Therapy mentioned, no dates or weeks", q("therapy"));
  const c2 = f.leg_pain && f.exam_finding ? mk("C2", "supported", "Leg pain and positive straight leg raise", q("leg_pain", "exam_finding")) : mk("C2", "missing", f.leg_pain ? "No examination finding in the note" : f.exam_finding ? "No leg pain in the note" : "Not mentioned", q("leg_pain", "exam_finding"));
  let c3: Criterion;
  if (!f.xray_date) c3 = mk("C3", "missing", "No lumbar X-ray date in the note", q("xray"));
  else { const d = daysBetween(f.xray_date, today); c3 = mk("C3", d >= 0 && d <= p.xray_days ? "supported" : "not_met", `${fmtLong(f.xray_date)}, ${d} days ago`, q("xray")); }
  const c4 = f.signed ? mk("C4", "supported", "Signed order", q("signed")) : mk("C4", "missing", "No signature in the note", []);
  if (expedited && f.worsening_weakness) for (const c of [c1, c3]) if (c.status !== "supported") { c.status = "waived"; c.detail = "Waived: expedited for worsening weakness"; }
  return [c1, c2, c3, c4];
}
/** R5: 10 + 40 per missing or not met + 25 per unclear + 20 out of network, maximum 95. */
export function risk(cs: Pick<Criterion, "status">[], inNetwork = true) {
  const n = (...s: string[]) => cs.filter((c) => s.includes(c.status)).length;
  return Math.min(95, 10 + 40 * n("missing", "not_met") + 25 * n("unclear") + (inNetwork ? 0 : 20));
}
export const level = (r: number) => (r < 30 ? "Low" : r < 60 ? "Medium" : "High");
export const isComplete = (cs: Pick<Criterion, "status">[]) => cs.every((c) => c.status === "supported" || c.status === "waived");
export const supportedCount = (cs: Criterion[]) => cs.filter((c) => c.status === "supported").length;
export const dueAt = (submitted: number, urgency: "standard" | "expedited", p: Pick<Policy, "standard_days" | "expedited_hours">) => submitted + (urgency === "expedited" ? p.expedited_hours * HOUR : p.standard_days * DAY);
export const denialDates = (notice: string, peerDays = 5, appealDays = 65) => ({ peer_by: addBusinessDays(notice, peerDays), appeal_by: addDays(notice, appealDays) });

export function coverage(s: State, patientId: string) {
  const e = s.eligibility.find((x) => x.patient_id === patientId);
  if (!e) return { active: false, inNetwork: true, text: "No coverage record" };
  const active = e.active_to >= isoDate(s.now);
  return { active, inNetwork: e.in_network, text: active ? `Coverage active to ${fmtLong(e.active_to)}` : `Coverage ended ${fmtLong(e.active_to)}` };
}
export function blockers(s: State, r: Request): string[] {
  const c = coverage(s, r.patient_id);
  return [...(c.active ? [] : [c.text]), ...r.criteria.filter((x) => x.status !== "supported" && x.status !== "waived").map((x) => `${x.id} ${x.status.replace("_", " ")}: ${x.detail}`)];
}
export const docWeeks = (d?: Doc) => (d?.from_date && d.to_date ? wholeWeeks(d.from_date, d.to_date) : null);

export type Deadline = { id: string; request: Request; label: string; at: number; done: boolean; kind: "decision" | "reply" | "peer" | "appeal"; missed: boolean };
const eod = (iso: string) => houston(addDays(iso, 1)) - 60_000;
export function deadlines(s: State): Deadline[] {
  const out: Deadline[] = [];
  for (const r of s.requests) if (r.status === "pending" && r.due_at) out.push({ id: r.id, request: r, label: "Payer decision due", at: r.due_at, done: false, kind: "decision", missed: r.due_at <= s.now });
  for (const p of s.replies) {
    const r = s.requests.find((x) => x.id === p.request_id)!; const done = !!p.sent_at; if (done) continue;
    if (p.respond_by) out.push({ id: p.id, request: r, label: "Our answer due", at: p.respond_by, done, kind: "reply", missed: p.respond_by <= s.now });
    if (p.peer_by) out.push({ id: p.id + "-p", request: r, label: "Peer-to-peer call by", at: eod(p.peer_by), done, kind: "peer", missed: false });
    if (p.appeal_by) out.push({ id: p.id + "-a", request: r, label: "Appeal due", at: eod(p.appeal_by), done, kind: "appeal", missed: eod(p.appeal_by) <= s.now });
  }
  return out.sort((a, b) => a.at - b.at);
}
export function metrics(s: State) {
  const sent = s.requests.filter((r) => r.submitted_at), complete = sent.filter((r) => r.complete).length, ds = deadlines(s);
  const next = ds.find((d) => d.at > s.now && d.kind !== "peer");
  return { sent: sent.length, complete, pct: sent.length ? Math.round((complete / sent.length) * 100) : 0, open: s.requests.filter((r) => r.status === "pending").length, nextHours: next ? Math.floor((next.at - s.now) / HOUR) : null, next, missed: ds.filter((d) => d.missed).length };
}
export const describeReply = (p: Reply) => (p.kind === "info" ? `Answer due ${p.respond_by ? fmtDT(p.respond_by) : "date not stated"}` : `Appeal by ${p.appeal_by ? fmtD(p.appeal_by) : "date not stated"}`);
