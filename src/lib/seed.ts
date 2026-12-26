import { DAY, DEMO_NOW, houston, fmtLong, isoDate, addMonths } from "./clock";
import type { Criterion, State } from "./types";
import { CRITERIA } from "./labels";

export const WALTER_NOTE = "67M, LBP, leg pain L. PT 2x/wk 10/19 to 12/14, naproxen not touching it. SLR + L. XR lumbar 12/16, no fx. No bowel/bladder sx. MRI L-spine w/o. Signed P. Raman MD.";
export const THIN_NOTE = "Leg pain. Tried some PT. SLR + L. XR 12/16. MRI L-spine w/o. Signed";
export const FULL_NOTE = "Leg pain. PT 10/19 to 12/14, no relief. SLR + L. XR 12/16. No bowel/bladder sx. MRI L-spine w/o. Signed";
export const GRACE_NOTE = "Leg pain, L foot weakness worse over 5 days. PT 3 wks. SLR + L. MRI L-spine w/o. Signed";

const crit = (o: Partial<Record<Criterion["id"], [Criterion["status"], string]>> = {}): Criterion[] =>
  (["C1", "C2", "C3", "C4"] as const).map((id) => ({ id, label: CRITERIA[id], status: o[id]?.[0] ?? "supported", detail: o[id]?.[1] ?? "Documented when the request was sent", quotes: [] }));

export function freshState(): State {
  const b = (id: string, at = DEMO_NOW - 30 * DAY) => ({ id, practice_id: "bayou" as const, created_at: at });
  const people: [string, string, string, string?][] = [
    ["walter", "Walter Jennings", "4471"], ["denise", "Denise Fowler", "2208", "2026-12-31"], ["samuel", "Samuel Ortiz", "9035"], ["omar", "Omar Haddad", "6612"], ["rosa", "Rosa Medina", "1847"], ["helen", "Helen Brooks", "3390"],
    ["grace", "Grace Liu", "5526"], ["leon", "Leon Carter", "7713"], ["ida", "Ida Fontenot", "8154"], ["marcus", "Marcus Webb", "2961"], ["tuyet", "Tuyet Pham", "4082"], ["earl", "Earl Simmons", "6377"],
  ];
  const at = houston;
  const sent: [string, string, number, State["requests"][number]["status"], Partial<State["requests"][number]>][] = [
    ["ida", "BMA-20352", at("2026-12-14", "10:15"), "approved", { valid_to: "2027-02-17", decided_at: at("2026-12-18", "14:00") }],
    ["marcus", "BMA-20360", at("2026-12-16", "09:40"), "approved", { valid_to: "2027-02-20", decided_at: at("2026-12-21", "11:00") }],
    ["tuyet", "BMA-20371", at("2026-12-21", "13:05"), "approved", { valid_to: "2027-02-26", decided_at: at("2026-12-28", "09:30") }],
    ["earl", "BMA-20379", at("2026-12-28", "15:20"), "approved", { valid_to: "2027-03-02", decided_at: at("2027-01-04", "10:00") }],
    ["leon", "BMA-20384", at("2027-01-05", "10:00"), "pending", {}],
    ["omar", "BMA-20388", at("2027-01-08", "11:00"), "pending", { via: "fax", complete: false, risk: 35, criteria: crit({ C1: ["unclear", "Therapy mentioned, no dates or weeks"] }) }],
    ["rosa", "BMA-20391", at("2027-01-04", "09:30"), "denied", { via: "fax", complete: false, risk: 50, criteria: crit({ C1: ["missing", "Therapy not mentioned"] }), decided_at: at("2027-01-08", "09:00") }],
    ["helen", "BMA-20395", at("2027-01-08", "14:00"), "pending", {}],
  ];
  const msg = (id: string, kind: State["messages"][number]["kind"], patient_id: string, subject: string, text: string, order: string | null, time: string, status: "unread" | "read" = "unread") =>
    ({ ...b("msg-" + id, at("2027-01-11", time)), external_id: "ext-" + id, kind, patient_id, order_id: order, subject, text, status });
  const messages: State["messages"] = [
    msg("walter", "order", "walter", "MRI order", WALTER_NOTE, "ord-walter", "08:42"),
    msg("denise", "order", "denise", "MRI order", WALTER_NOTE.replace("67M", "58F"), "ord-denise", "08:35"),
    msg("samuel", "patient", "samuel", "Patient message", "Numb between the legs and can't pee", null, "08:31"),
    msg("omar", "fax", "omar", "Payer fax", "Bluestem Medicare Advantage. Request BMA-20388, Omar Haddad. Additional information needed: therapy notes by 01/13/2027 5:00 PM.", null, "08:20"),
    msg("rosa", "letter", "rosa", "Payer letter", "Bluestem Medicare Advantage. Rosa Medina, request BMA-20391 denied. Notice 01/08/2027. Therapy not documented.", null, "08:12"),
    msg("helen", "letter", "helen", "Payer letter", "Bluestem Medicare Advantage. Helen Brooks, request BMA-20395 approved. Valid to 03/12/2027.", null, "08:05"),
    msg("grace", "order", "grace", "MRI order", GRACE_NOTE, "ord-grace", "07:55", "read"),
  ];
  const graceCriteria: Criterion[] = [
    { id: "C1", label: CRITERIA.C1, status: "not_met", detail: "3 of 6 weeks", quotes: ["PT 3 wks"] },
    { id: "C2", label: CRITERIA.C2, status: "supported", detail: "Leg pain and positive straight leg raise", quotes: ["Leg pain", "SLR + L"] },
    { id: "C3", label: CRITERIA.C3, status: "missing", detail: "No lumbar X-ray date in the note", quotes: [] },
    { id: "C4", label: CRITERIA.C4, status: "supported", detail: "Signed order", quotes: ["Signed"] },
  ];
  const s: State = {
    schema: 3, now: DEMO_NOW, seq: 100, next_ref: 20417,
    users: [{ ...b("maria"), name: "Maria Delgado", role: "coordinator" }, { ...b("raman"), name: "Dr. Priya Raman", role: "doctor" }, { ...b("angela"), name: "Angela Torres", role: "administrator" }],
    patients: people.map(([id, name, m]) => ({ ...b(id), name, member_id_masked: "*****" + m })),
    eligibility: people.map(([id, , , to]) => ({ ...b("elig-" + id), patient_id: id, active_to: to ?? "2027-12-31", in_network: true })),
    orders: people.filter(([id]) => id !== "samuel").map(([id]) => ({ ...b("ord-" + id), patient_id: id, cpt: "72148", icd10: id === "helen" || id === "earl" ? "M54.17" : "M54.16" })),
    documents: [
      { ...b("doc-omar-pt"), patient_id: "omar", kind: "therapy_notes", from_date: "2026-10-26", to_date: "2026-12-21", text: "Physical therapy notes, 10/26/2026 to 12/21/2026. Two visits a week. Leg pain unchanged after therapy." },
      { ...b("doc-rosa-pt"), patient_id: "rosa", kind: "therapy_notes", from_date: "2026-10-12", to_date: "2026-11-30", text: "Physical therapy notes, 10/12/2026 to 11/30/2026. Two visits a week. Leg pain unchanged after therapy." },
    ],
    messages, proposals: [{
      ...b("prop-grace", at("2027-01-11", "08:00")), message_id: "msg-grace", confidence: 0.9, kb_ids: ["KB-1 v1", "KB-2 v1", "KB-3 v1"], mode: "Offline AI", outcome: "Draft request", evidence: ["PT 3 wks", "Leg pain", "SLR + L", "Signed", "weakness worse"],
      reason: "2 of 4 criteria supported. Worsening weakness: Dr. Raman may support expedited review.", draft: "", request_id: "req-grace", decided_by: null,
      facts: { intent: "new_request", emergency: false, emergency_words: null, service: "72148", therapy: "weeks", start: null, end: null, weeks: 3, leg_pain: true, exam_finding: true, xray_date: null, signed: true, worsening_weakness: true, notice_date: null, respond_by: null, valid_to: null, denial_reason: null, evidence: [{ field: "therapy", quote: "PT 3 wks" }, { field: "leg_pain", quote: "Leg pain" }, { field: "exam_finding", quote: "SLR + L" }, { field: "signed", quote: "Signed" }, { field: "weakness", quote: "weakness worse" }], draft: "", confidence: 0.9 },
    }],
    requests: [
      ...sent.map(([p, reference, t, status, o]) => ({ ...b("req-" + p, t), order_id: "ord-" + p, patient_id: p, cpt: "72148", reference, urgency: "standard" as const, supported_by: null, criteria: crit(), risk: 10, kb_version: 1, complete: true, via: "portal" as const, submitted_at: t, due_at: t + 7 * DAY, approved_by: "Maria Delgado", valid_to: null, decided_at: null, status, ...o })),
      { ...b("req-grace", at("2027-01-11", "08:00")), order_id: "ord-grace", patient_id: "grace", cpt: "72148", reference: null, urgency: "standard", supported_by: null, criteria: graceCriteria, risk: 90, kb_version: 1, complete: false, via: "portal", submitted_at: null, due_at: null, approved_by: null, valid_to: null, decided_at: null, status: "draft" },
    ],
    submissions: sent.map(([p, , t]) => ({ ...b("sub-" + p, t), request_id: "req-" + p, key: "key-req-" + p, result: "success" as const })),
    replies: [], tasks: [{ ...b("task-grace", at("2027-01-11", "08:00")), kind: "expedite_review", level: 0, patient_id: "grace", entity_id: "req-grace", text: "Weakness is getting worse in Grace Liu's note. Decide if expedited review is supported.", assigned_to: "raman", status: "open" }],
    settings: { ...b("settings"), switches: { letters: true, escalation: true, ai: true, rules_only: false } },
    kb_entries: [
      { ...b("kb1v1"), key: "KB-1", version: 1, title: "Service codes", text: "CPT 72148 (lumbar MRI without contrast) needs authorization. CPT 72100 (lumbar X-ray) does not.", values: { "72148": 1, "72100": 0 } },
      { ...b("kb2v1"), key: "KB-2", version: 1, title: "Lumbar MRI policy", text: kb2Text(6), values: { min_weeks: 6, therapy_months: 6, xray_days: 90 } },
      { ...b("kb3v1"), key: "KB-3", version: 1, title: "Decision clocks", text: kb3Text(7, 72), values: { standard_days: 7, expedited_hours: 72 } },
      { ...b("kb4v1"), key: "KB-4", version: 1, title: "Emergency signs", text: "Numbness between the legs, new inability to pass urine, loss of bowel control, sudden leg paralysis. Emergency care needs no authorization. Call 911 or go to the nearest emergency department now.", values: {} },
      { ...b("kb5v1"), key: "KB-5", version: 1, title: "Denials", text: "Peer-to-peer call within 5 business days of the notice (sample rule). Appeal within 65 calendar days of the notice (Medicare Advantage). Needs local legal review.", values: { peer_business_days: 5, appeal_days: 65 } },
    ],
    memories: [], ai_runs: [], audit_events: [],
  };
  let i = 0;
  const seedAudit = (actor: string, role: string, action: string, entity: string, corr: string, t: number, after: unknown) => s.audit_events.push({ ...b("aud-" + ++i, t), actor, role, action, entity_id: entity, before: null, after: JSON.stringify(after), correlation_id: corr, at: t });
  s.requests.filter((r) => r.submitted_at).forEach((r) => seedAudit("Maria Delgado", "coordinator", "submission.sent", r.id, "case-" + r.patient_id, r.submitted_at!, { reference: r.reference, status: "pending", via: r.via }));
  s.messages.forEach((m) => seedAudit("Inbox", "system", m.kind === "order" ? "order.received" : "message.received", m.id, "case-" + m.patient_id, m.created_at, { external_id: m.external_id, status: "unread" }));
  s.audit_events.sort((a, c) => a.at - c.at);
  return s;
}
export const kb2Text = (w: number) => `C1: at least ${w} weeks of conservative therapy in the last 6 months. C2: leg pain with an examination finding (positive straight leg raise). C3: lumbar X-ray in the last 90 days. C4: signed order. Expedited: needs a doctor's statement that waiting could seriously harm life, health or function; for worsening weakness this waives C1 and C3.`;
export const kb3Text = (d: number, h: number) => `Medicare Advantage decision clocks, calendar time from submission: standard ${d} days, expedited ${h} hours (CMS-0057-F, from January 1, 2026). Needs local legal review.`;

/** Retention, run on load: messages 90 days after decision, audit 6 years, expired memory. */
export function purge(s: State): State {
  const gone = s.requests.filter((r) => r.decided_at && r.decided_at < s.now - 90 * DAY);
  const old = (m: State["messages"][number]) => gone.some((r) => m.order_id === r.order_id || (!!r.reference && m.text.includes(r.reference)));
  const six = houston(addMonths(isoDate(s.now), -72));
  return { ...s, messages: s.messages.filter((m) => !old(m)), audit_events: s.audit_events.filter((a) => a.at >= six), memories: s.memories.filter((m) => !m.expires_at || m.expires_at > s.now) };
}
export { fmtLong };
