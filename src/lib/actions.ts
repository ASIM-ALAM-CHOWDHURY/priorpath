/** The one write path: check the role, change a copy, validate with Zod, add an audit event. Any failure changes nothing. */
import { assess, offlineRead, recordFor, type Assessment } from "./agent";
import { DAY, HOUR, addMonths, fmtD, fmtDT, houston, isoDate, timeLeft } from "./clock";
import { EMERGENCY_TEXT, PERSONA } from "./labels";
import { blockers, coverage, criteria, dueAt, isComplete, latestKb, policy, risk } from "./rules";
import { freshState, kb2Text, kb3Text } from "./seed";
import { State, type Actor, type AiRun, type Facts, type Mode, type Role, type Task } from "./types";

export const PERMS = {
  "message.read": ["coordinator", "administrator", "system"], "message.receive_again": ["coordinator", "administrator"], "note.thin": ["coordinator", "administrator"],
  "request.submit": ["coordinator", "administrator"], "reply.send": ["coordinator", "administrator"], "appeal.send": ["coordinator", "administrator"], "approval.record": ["coordinator", "administrator"],
  "memory.save": ["coordinator", "administrator"], "memory.delete": ["coordinator", "administrator"],
  "request.expedite": ["doctor"], "addendum.sign": ["doctor"], "appeal.sign": ["doctor"],
  "policy.change": ["administrator"], "switch.change": ["administrator"], "user.change": ["administrator"], "ai.auto_offline": ["system"], "privacy.rules_only": ["coordinator", "doctor", "administrator"],
  "task.done": ["coordinator", "doctor", "administrator"], "clock.move": ["coordinator", "doctor", "administrator", "system"], "ai.run": ["system"],
} satisfies Record<string, Actor[]>;
export type Action = keyof typeof PERMS;
export const can = (role: Actor, a: Action) => (PERMS[a] as Actor[]).includes(role);
export class Refused extends Error {}

type Tx = { s: State; id: (p: string) => string; base: (p: string) => { id: string; practice_id: "bayou"; created_at: number }; log: (action: string, entity: string, before: unknown, after: unknown, corr?: string, who?: [string, string]) => void; actor: string; role: Actor };
export function write(prev: State, role: Actor, action: Action, corr: string, fn: (t: Tx) => void): State {
  if (!can(role, action)) throw new Refused(`The ${role} role cannot do this.`);
  const user = role === "system" ? null : prev.users.find((u) => u.id === PERSONA[role]);
  if (user && user.role === "read_only") throw new Refused(`${user.name} is set to read only by the administrator.`);
  const s = structuredClone(prev);
  const id = (p: string) => `${p}-${++s.seq}`;
  const base = (p: string) => ({ id: id(p), practice_id: "bayou" as const, created_at: s.now });
  const actor = user?.name ?? "PriorPath";
  const events: State["audit_events"] = [];
  const log: Tx["log"] = (a, entity, before, after, c = corr, who = [actor, role]) => events.push({ ...base("aud"), actor: who[0], role: who[1], action: a, entity_id: entity, before: before == null ? null : JSON.stringify(before), after: after == null ? null : JSON.stringify(after), correlation_id: c, at: s.now });
  fn({ s, id, base, log, actor, role });
  if (!events.length) log(action, corr, null, null);
  s.audit_events.push(...events);
  const ok = State.safeParse(s);
  if (!ok.success) throw new Refused(ok.error.issues[0].message);
  return ok.data;
}
const corrOf = (s: State, patient: string | null) => `case-${patient ?? "unknown"}`;
export const nameOf = (s: State, patient: string | null) => s.patients.find((p) => p.id === patient)?.name ?? "Unknown patient";
export const activeProposal = (s: State, messageId: string) => s.proposals.filter((p) => p.message_id === messageId).at(-1);

function task(t: Tx, kind: string, assigned: string, text: string, patient: string | null, entity: string | null, lvl = 0) {
  if (t.s.tasks.some((x) => x.kind === kind && x.entity_id === entity && x.level === lvl && x.status === "open")) return;
  const row: Task = { ...t.base("task"), kind, level: lvl, patient_id: patient, entity_id: entity, text, assigned_to: assigned, status: "open" };
  t.s.tasks.push(row);
}
const closeTasks = (s: State, entity: string, kinds: string[]) => s.tasks.forEach((x) => { if (x.entity_id === entity && kinds.includes(x.kind)) x.status = "done"; });

/** Step 1 of a read, before any AI call: which patient, request and documents this message is about. */
export function contextFor(s: State, messageId: string) {
  const m = s.messages.find((x) => x.id === messageId)!;
  const ref = m.text.match(/\bBMA-\d+\b/)?.[0];
  const request = ref ? s.requests.find((r) => r.reference === ref) : undefined;
  const patient_id = request?.patient_id ?? m.patient_id;
  const docs = s.documents.filter((d) => d.patient_id === patient_id);
  return { m, ref, request, patient_id, docs };
}

export function applyRead(prev: State, role: Actor, messageId: string, facts: Facts, mode: Mode, aiDraft = true): State {
  const { m, ref, request, patient_id, docs } = contextFor(prev, messageId);
  return write(prev, role, "message.read", corrOf(prev, patient_id), (t) => {
    const { s } = t; const msg = s.messages.find((x) => x.id === m.id)!;
    if (s.requests.some((r) => r.order_id === m.order_id && r.submitted_at)) throw new Refused("This order was already submitted.");
    msg.status = "read";
    const cov = patient_id ? coverage(s, patient_id) : null, name = nameOf(s, patient_id);
    const a: Assessment = assess(s, facts, { kind: m.kind, patient: name, reference: ref, docs, inNetwork: cov?.inNetwork, record: recordFor(s, m.text, patient_id) }, aiDraft);
    const prop = { ...t.base("prop"), message_id: m.id, facts, evidence: facts.evidence.map((e) => e.quote), confidence: facts.confidence, kb_ids: a.kb_ids, mode, outcome: a.outcome, reason: a.reason, draft: a.draft, request_id: null as string | null, decided_by: null };
    if (a.criteria && facts.intent === "new_request") {
      const other = s.requests.find((r) => r.patient_id === patient_id && r.cpt === facts.service && (r.status === "draft" || r.status === "pending") && r.order_id !== m.order_id);
      if (other) { prop.outcome = "Refused: already active"; prop.reason = `${name} already has an active request for CPT ${facts.service}: ${other.reference ?? "a saved draft"}.`; prop.draft = ""; prop.request_id = other.id; }
      else {
        const p = policy(s); let r = s.requests.find((x) => x.order_id === m.order_id && x.status === "draft");
        const fields = { criteria: a.criteria, risk: a.risk!, complete: a.complete, kb_version: p.version, cpt: facts.service!, urgency: "standard" as const, supported_by: null };
        if (r) Object.assign(r, fields);
        else { r = { ...t.base("req"), order_id: m.order_id!, patient_id: patient_id!, reference: null, via: "portal", submitted_at: null, due_at: null, approved_by: null, valid_to: null, decided_at: null, status: "draft", ...fields }; s.requests.push(r); }
        prop.request_id = r.id;
        closeTasks(s, r.id, ["doctor_question"]);
        if (!a.complete) task(t, "doctor_question", "raman", a.draft, patient_id, r.id);
        if (cov && !cov.active) task(t, "new_card", "maria", `Ask ${name} for the new insurance card. ${cov.text}.`, patient_id, r.id);
        if (a.suggestExpedited) task(t, "expedite_review", "raman", `Weakness is getting worse in ${name}'s note. Decide if expedited review is supported.`, patient_id, r.id);
      }
    } else if (a.intent === "emergency") {
      task(t, "emergency", "raman", `Emergency signs in ${name}'s message: "${facts.emergency_words ?? "see message"}". Patient instruction: ${EMERGENCY_TEXT}.`, patient_id, m.id);
    } else if (["payer_info", "payer_denial", "payer_approval"].includes(a.intent) && !request) {
      prop.outcome = "Staff task"; prop.reason = `No request matches ${ref ?? "this letter"}.`; prop.draft = ""; task(t, "unknown_reference", "maria", `Find the request for this payer message: ${ref ?? "no reference given"}.`, patient_id, m.id);
    } else if (a.intent === "payer_info" || a.intent === "payer_denial") {
      const kind = a.intent === "payer_info" ? "info" as const : "appeal" as const, proof = docs.filter((d) => d.kind === "therapy_notes");
      const old = s.replies.find((x) => x.request_id === request!.id && x.kind === kind);
      if (old?.sent_at || old?.signed_by) throw new Refused("This message was already answered.");
      const fields = { text: a.draft, respond_by: a.respond_at ?? null, peer_by: a.peer_by ?? null, appeal_by: a.appeal_by ?? null, document_ids: proof.map((d) => d.id) };
      if (old) Object.assign(old, fields); else s.replies.push({ ...t.base("rep"), request_id: request!.id, kind, signed_by: null, sent_at: null, ...fields });
      const live = s.requests.find((r) => r.id === request!.id)!;
      if (kind === "appeal") {
        if (live.status === "pending") { live.status = "denied"; live.decided_at = s.now; s.memories = s.memories.filter((x) => x.request_id !== live.id); closeTasks(s, live.id, ["call_payer", "complaint"]); }
        task(t, "sign_appeal", "raman", proof.length ? `Review and sign the appeal for ${name}, due ${fmtD(a.appeal_by!)}. Peer-to-peer call by ${fmtD(a.peer_by!)}.` : `No proof is on file to appeal for ${name}. Please send therapy records or call the payer by ${fmtD(a.peer_by!)}.`, patient_id, live.id);
      } else task(t, "answer_payer", "maria", `Answer the payer about ${name}${a.respond_at ? ` by ${fmtDT(a.respond_at)}` : ""}.`, patient_id, live.id);
      prop.request_id = live.id;
    } else if (a.intent === "payer_approval") prop.request_id = request!.id;
    else if (a.intent === "status_question") { const rec = recordFor(s, m.text, patient_id); prop.request_id = rec?.id ?? null; if (!rec) task(t, "unclear", "maria", "Answer this status question. No request on file matches it.", patient_id, m.id); }
    else if (a.intent === "treatment_question") task(t, "treatment_question", "raman", `${name} asks about treatment. Please answer directly.`, patient_id, m.id);
    else if (a.intent === "unclear") task(t, "unclear", "maria", "Check this message. PriorPath could not tell what it needs.", patient_id, m.id);
    s.proposals.push(prop);
    t.log("proposal.created", m.id, { status: m.status }, { status: "read", outcome: prop.outcome, risk: a.risk, mode, sources: a.kb_ids }, undefined, ["AI proposal", "system"]);
  });
}
export const readOffline = (s: State, role: Actor, id: string) => { const { m } = contextFor(s, id); const r = offlineRead(m.text, s.now); return applyRead(s, role, id, r.facts, r.mode, false); };

export const useNote = (prev: State, role: Actor, messageId: string, text: string, label: string) => write(prev, role, "note.thin", corrOf(prev, prev.messages.find((m) => m.id === messageId)!.patient_id), (t) => {
  const m = t.s.messages.find((x) => x.id === messageId)!;
  if (t.s.requests.some((r) => r.order_id === m.order_id && r.submitted_at)) throw new Refused("This order was already submitted.");
  t.s.proposals = t.s.proposals.filter((p) => p.message_id !== messageId);
  const ids = t.s.requests.filter((r) => r.order_id === m.order_id && r.status === "draft").map((r) => r.id);
  t.s.requests = t.s.requests.filter((r) => !ids.includes(r.id)); t.s.tasks = t.s.tasks.filter((x) => !ids.includes(x.entity_id ?? "")); t.s.submissions = t.s.submissions.filter((x) => !ids.includes(x.request_id));
  t.log("note.changed", m.id, { status: m.status }, { status: "unread", note: label }); m.text = text; m.status = "unread";
});

/** R2, R4 and idempotency. The key belongs to the request, so a retry can never create a second one. */
export function submit(prev: State, role: Actor, requestId: string, connectionDown = false): State {
  const r0 = prev.requests.find((r) => r.id === requestId); if (!r0) throw new Refused("Request not found.");
  if (prev.submissions.some((x) => x.request_id === requestId && x.result === "success")) return prev;
  return write(prev, role, "request.submit", corrOf(prev, r0.patient_id), (t) => {
    const { s } = t, r = s.requests.find((x) => x.id === requestId)!, b = blockers(s, r);
    if (b.length) throw new Refused("Submission blocked. " + b.join(". "));
    const before = { status: r.status, reference: r.reference, approved_by: r.approved_by }, key = "key-" + r.id;
    if (!r.approved_by) { r.approved_by = t.actor; t.log("request.approved", r.id, before, { ...before, approved_by: t.actor }); }
    const prop = s.proposals.filter((p) => p.request_id === r.id).at(-1); if (prop) prop.decided_by = t.actor;
    s.submissions.push({ ...t.base("sub"), request_id: r.id, key, result: connectionDown ? "failed" : "success" });
    const mid = { ...before, approved_by: r.approved_by };
    if (connectionDown) { t.log("submission.failed", r.id, mid, { ...mid, result: "Not sent, draft kept", key }); return; }
    Object.assign(r, { reference: `BMA-${s.next_ref++}`, status: "pending", submitted_at: s.now, due_at: dueAt(s.now, r.urgency, policy(s)) });
    s.messages.forEach((m) => { if (m.order_id === r.order_id) m.status = "done"; });
    s.memories.push({ ...t.base("mem"), kind: "case", request_id: r.id, text: `${nameOf(s, r.patient_id)}: all criteria shown at submission, waiting for the payer.`, expires_at: null });
    t.log("submission.sent", r.id, mid, { status: "pending", reference: r.reference, due: fmtDT(r.due_at!), key, simulated: true });
  });
}
export const lastSubmission = (s: State, requestId: string) => s.submissions.filter((x) => x.request_id === requestId).at(-1);

export const receiveAgain = (prev: State, role: Actor, messageId: string) => { const m = prev.messages.find((x) => x.id === messageId)!; return write(prev, role, "message.receive_again", corrOf(prev, m.patient_id), (t) => t.log("message.repeat_ignored", m.id, { external_id: m.external_id, status: m.status }, { external_id: m.external_id, status: m.status, result: "Already handled" })); };

export const supportExpedited = (prev: State, role: Actor, requestId: string) => { const r0 = prev.requests.find((r) => r.id === requestId)!; return write(prev, role, "request.expedite", corrOf(prev, r0.patient_id), (t) => {
  const { s } = t, r = s.requests.find((x) => x.id === requestId)!, prop = s.proposals.filter((p) => p.request_id === r.id).at(-1);
  if (r.status !== "draft" || !prop) throw new Refused("Only a draft can be changed to expedited.");
  const before = { urgency: r.urgency, risk: r.risk };
  r.urgency = "expedited"; r.supported_by = t.actor; r.criteria = criteria(prop.facts, policy(s), s.now, true); r.risk = risk(r.criteria, coverage(s, r.patient_id).inNetwork); r.complete = isComplete(r.criteria);
  closeTasks(s, r.id, ["expedite_review", ...(r.complete ? ["doctor_question"] : [])]);
  if (r.complete) task(t, "ready", "maria", `${nameOf(s, r.patient_id)}'s expedited request is ready for your approval.`, r.patient_id, r.id);
  t.log("request.expedited", r.id, before, { urgency: r.urgency, risk: r.risk, supported_by: t.actor, statement: "Waiting could seriously harm life, health or function" });
}); };

export const signAddendum = (prev: State, role: Actor, requestId: string, text: string) => { const r = prev.requests.find((x) => x.id === requestId)!; return write(prev, role, "addendum.sign", corrOf(prev, r.patient_id), (t) => {
  const clean = text.trim(); if (clean.length < 5 || clean.length > 300) throw new Refused("Write 5 to 300 characters.");
  const m = t.s.messages.find((x) => x.order_id === r.order_id)!; const next = `${m.text.replace(/\.?\s*$/, ".")} Addendum: ${clean}.`; if (next.length > 1000) throw new Refused("The note would be longer than 1,000 characters.");
  const d = { ...t.base("doc"), patient_id: r.patient_id, kind: "addendum" as const, from_date: null, to_date: null, text: `${clean} Signed by ${t.actor}.` };
  t.s.documents.push(d); m.text = next; t.log("addendum.signed", d.id, null, { signed_by: t.actor, request: r.id });
}); };

const replyOp = (prev: State, role: Actor, action: Action, id: string, fn: (t: Tx, p: State["replies"][number], r: State["requests"][number]) => void) => { const p0 = prev.replies.find((x) => x.id === id)!, r0 = prev.requests.find((r) => r.id === p0.request_id)!; return write(prev, role, action, corrOf(prev, r0.patient_id), (t) => fn(t, t.s.replies.find((x) => x.id === id)!, t.s.requests.find((r) => r.id === r0.id)!)); };
const letterOk = (text: string) => { if (text.trim().length < 20 || text.length > 1200) throw new Refused("Write a letter of 20 to 1,200 characters."); };
export const sendReply = (s: State, role: Actor, id: string, text: string) => replyOp(s, role, "reply.send", id, (t, p, r) => {
  if (p.sent_at) throw new Refused("Already sent."); letterOk(text); p.text = text; p.sent_at = t.s.now; closeTasks(t.s, r.id, ["answer_payer"]);
  t.s.messages.forEach((m) => { if (r.reference && m.text.includes(r.reference)) m.status = "done"; });
  t.s.memories.push({ ...t.base("mem"), kind: "case", request_id: r.id, text: "Therapy notes were sent to the payer.", expires_at: null });
  t.log("reply.sent", p.id, { sent: false }, { sent: true, documents: p.document_ids, approved_by: t.actor, simulated: true });
});
export const signAppeal = (s: State, role: Actor, id: string, text: string) => replyOp(s, role, "appeal.sign", id, (t, p, r) => {
  if (p.signed_by) throw new Refused("Already signed."); if (!p.document_ids.length) throw new Refused("There is no proof on file to cite."); letterOk(text); p.text = text; p.signed_by = t.actor; closeTasks(t.s, r.id, ["sign_appeal"]);
  task(t, "send_appeal", "maria", `Send the signed appeal for ${nameOf(t.s, r.patient_id)} by ${fmtD(p.appeal_by!)}.`, r.patient_id, r.id);
  t.log("appeal.signed", p.id, { signed_by: null }, { signed_by: t.actor });
});
export const sendAppeal = (s: State, role: Actor, id: string) => replyOp(s, role, "appeal.send", id, (t, p, r) => {
  if (!p.signed_by) throw new Refused("Dr. Raman must sign first."); if (p.sent_at) throw new Refused("Already sent."); p.sent_at = t.s.now; closeTasks(t.s, r.id, ["send_appeal"]);
  t.log("appeal.sent", p.id, { sent: false }, { sent: true, documents: p.document_ids, simulated: true });
});
export const recordApproval = (prev: State, role: Actor, messageId: string) => { const prop = activeProposal(prev, messageId)!, r0 = prev.requests.find((r) => r.id === prop.request_id)!; return write(prev, role, "approval.record", corrOf(prev, r0.patient_id), (t) => {
  const r = t.s.requests.find((x) => x.id === r0.id)!; if (r.status !== "pending") throw new Refused("This request already has a decision.");
  r.status = "approved"; r.valid_to = prop.facts.valid_to; r.decided_at = t.s.now; t.s.memories = t.s.memories.filter((m) => m.request_id !== r.id); closeTasks(t.s, r.id, ["call_payer", "complaint"]);
  t.s.messages.find((m) => m.id === messageId)!.status = "done"; t.s.proposals.find((p) => p.id === prop.id)!.decided_by = t.actor;
  t.log("approval.recorded", r.id, { status: "pending" }, { status: "approved", valid_to: r.valid_to });
}); };
export const PAYER_MEMORY = "Bluestem asks for visit dates";
export const remember = (s: State, role: Actor) => write(s, role, "memory.save", "payer-memory", (t) => { if (t.s.memories.some((m) => m.text === PAYER_MEMORY)) throw new Refused("Already remembered."); const m = { ...t.base("mem"), kind: "payer" as const, request_id: null, text: PAYER_MEMORY, expires_at: houston(addMonths(isoDate(t.s.now), 12)) }; t.s.memories.push(m); t.log("memory.saved", m.id, null, { text: m.text, expires: isoDate(m.expires_at) }); });
export const forget = (s: State, role: Actor, id: string) => write(s, role, "memory.delete", "payer-memory", (t) => { const m = t.s.memories.find((x) => x.id === id)!; t.s.memories = t.s.memories.filter((x) => x.id !== id); t.log("memory.deleted", id, { text: m.text }, null); });

/** R9. Runs after every clock move. */
export function escalate(t: Tx) {
  if (!t.s.settings.switches.escalation) return;
  for (const r of t.s.requests) {
    if (r.status !== "pending" || !r.due_at) continue;
    const left = r.due_at - t.s.now, name = nameOf(t.s, r.patient_id), has = (l: number) => t.s.tasks.some((x) => x.entity_id === r.id && x.level === l);
    if (left <= 0 && !has(2)) { closeTasks(t.s, r.id, ["call_payer"]); task(t, "complaint", "angela", `Complaint to Bluestem: request ${r.reference} for ${name} was due ${fmtDT(r.due_at)} and has no decision. Please decide today and confirm in writing.`, r.patient_id, r.id, 2); t.log("escalation.level_2", r.id, { level: has(1) ? 1 : 0 }, { level: 2, assigned_to: "Angela Torres", clock: timeLeft(r.due_at, t.s.now) }, corrOf(t.s, r.patient_id), ["Rules Agent", "system"]); }
    else if (left > 0 && left <= 24 * HOUR && !has(1)) { task(t, "call_payer", "maria", `Call the payer about ${name}, ${r.reference}. Decision due ${fmtDT(r.due_at)}.`, r.patient_id, r.id, 1); t.log("escalation.level_1", r.id, { level: 0 }, { level: 1, assigned_to: "Maria Delgado", clock: timeLeft(r.due_at, t.s.now) }, corrOf(t.s, r.patient_id), ["Rules Agent", "system"]); }
  }
}
export const moveClock = (s: State, role: Actor) => write(s, role, "clock.move", "demo-clock", (t) => { const b = fmtDT(t.s.now); t.s.now += DAY; t.log("clock.moved", "demo-clock", { now: b }, { now: fmtDT(t.s.now) }); escalate(t); });
export const levelOf = (s: State, r: { id: string; due_at: number | null; status: string }) => (r.status === "pending" ? Math.max(0, ...s.tasks.filter((x) => x.entity_id === r.id).map((x) => x.level)) : 0);
export const doneTask = (s: State, role: Role, id: string) => write(s, role, "task.done", corrOf(s, s.tasks.find((x) => x.id === id)!.patient_id), (t) => { const x = t.s.tasks.find((k) => k.id === id)!; if (role !== "administrator" && x.assigned_to !== PERSONA[role]) throw new Refused("This task belongs to someone else."); x.status = "done"; if (x.kind === "emergency") t.s.messages.forEach((m) => { if (m.id === x.entity_id) m.status = "done"; }); t.log(x.kind === "emergency" ? "emergency.handled" : "task.done", x.id, { status: "open" }, { status: "done" }); });

export const changePolicy = (s: State, role: Actor, c: { min_weeks?: number; standard_days?: number; expedited_hours?: number }) => write(s, role, "policy.change", "settings", (t) => {
  const bump = (key: string, values: Record<string, number>, text: string) => { const k = latestKb(t.s, key), n = { ...k, ...t.base("kb"), version: k.version + 1, values: { ...k.values, ...values }, text }; if (Object.keys(values).every((x) => k.values[x] === values[x])) return; t.s.kb_entries.push(n); t.log("policy.changed", key, { version: k.version, ...k.values }, { version: n.version, ...n.values }); };
  const p = policy(t.s), int = (n: number, a: number, b: number, w: string) => { if (!Number.isInteger(n) || n < a || n > b) throw new Refused(`${w}: use a whole number from ${a} to ${b}.`); return n; };
  if (c.min_weeks !== undefined) { const w = int(c.min_weeks, 1, 26, "Therapy weeks"); bump("KB-2", { min_weeks: w }, kb2Text(w)); }
  if (c.standard_days !== undefined || c.expedited_hours !== undefined) { const d = int(c.standard_days ?? p.standard_days, 1, 14, "Standard days"), h = int(c.expedited_hours ?? p.expedited_hours, 24, 96, "Expedited hours"); bump("KB-3", { standard_days: d, expedited_hours: h }, kb3Text(d, h)); }
  const np = policy(t.s); // drafts follow the new policy; submitted requests keep their version
  for (const r of t.s.requests) { const prop = t.s.proposals.filter((x) => x.request_id === r.id).at(-1); if (r.status !== "draft" || !prop) continue; r.criteria = criteria(prop.facts, np, t.s.now, r.urgency === "expedited"); r.risk = risk(r.criteria, coverage(t.s, r.patient_id).inNetwork); r.complete = isComplete(r.criteria); r.kb_version = np.version; }
});
export const setSwitch = (s: State, role: Actor, k: keyof State["settings"]["switches"], v: boolean, action: Action = k === "rules_only" ? "privacy.rules_only" : "switch.change") => write(s, role, action, "settings", (t) => { const b = t.s.settings.switches[k]; t.s.settings.switches[k] = v; t.log("switch.changed", k, { on: b }, { on: v }); if (action === "ai.auto_offline") task(t, "ai_alert", "angela", "AI was switched to Offline because a live test was below the pass mark.", null, "ai"); if (k === "escalation" && v) escalate(t); });
export const setUserRole = (s: State, role: Actor, id: string, r: State["users"][number]["role"]) => write(s, role, "user.change", "settings", (t) => { const u = t.s.users.find((x) => x.id === id)!; if (id === "angela") throw new Refused("The last administrator cannot be changed."); const b = u.role; u.role = r; t.log("user.role_changed", id, { role: b }, { role: r }); });
export const logRun = (s: State, run: Omit<AiRun, "id" | "practice_id" | "created_at">) => write(s, "system", "ai.run", "ai", (t) => { const x = { ...t.base("run"), ...run }; t.s.ai_runs.push(x); t.s.ai_runs = t.s.ai_runs.slice(-60); t.log("ai.run", x.id, null, { mode: run.mode, model: run.model, latency_ms: run.latency_ms, valid: run.valid }); });
export { freshState };
