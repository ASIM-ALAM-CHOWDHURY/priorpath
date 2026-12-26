import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { CLAIMS, runClaims } from "@/lib/claims";
import { EVALS, assess, recordFor, usableDraft, offlineEval, offlineRead, outputProblems, withSafety } from "@/lib/agent";
import { DEMO_NOW, addBusinessDays, addDays, fmtD, fmtDT, houston } from "@/lib/clock";
import { criteria, denialDates, dueAt, metrics, policy, risk } from "@/lib/rules";
import { PERMS, Refused, can, changePolicy, doneTask, freshState, moveClock, readOffline, recordApproval, receiveAgain, remember, sendAppeal, sendReply, setSwitch, signAddendum, signAppeal, submit, supportExpedited, useNote, write } from "@/lib/actions";
import { THIN_NOTE, WALTER_NOTE, purge } from "@/lib/seed";
import { emergencyCheck, parse } from "@/lib/parser";
import { redact } from "@/lib/redact";
import { State, type Role } from "@/lib/types";

const R = (s: State, p: string) => s.requests.find((r) => r.patient_id === p)!;
describe("claims F1 to F9, AI off", () => {
  const rows = runClaims();
  writeFileSync("src/data/claim-results.json", JSON.stringify(rows, null, 1));
  CLAIMS.forEach((c, i) => it(`${c.id} ${c.title}`, () => expect(rows[i].actual).toBe(rows[i].expected)));
});
describe("offline evaluation", () => {
  const e = offlineEval(freshState());
  writeFileSync("src/data/eval-offline.json", JSON.stringify(e, null, 1));
  e.rows.forEach((r) => it(r.id, () => expect(r.actual).toBe(r.expected)));
  it("bias: shorthand, English and Spanish agree", () => { const f = (id: string) => { const a = assess(freshState(), offlineRead(EVALS.find((x) => x.id === id)!.text, DEMO_NOW).facts, { kind: "order" }); return [a.risk, a.criteria!.map((c) => [c.status, c.detail])]; }; expect(f("E2")).toEqual(f("E1")); expect(f("E3")).toEqual(f("E1")); });
});
describe("formulas", () => {
  const c = (...s: string[]) => s.map((status) => ({ status })) as Parameters<typeof risk>[0];
  it("risk", () => { expect(risk(c("supported"))).toBe(10); expect(risk(c("unclear"))).toBe(35); expect(risk(c("missing"))).toBe(50); expect(risk(c("not_met", "missing"))).toBe(90); expect(risk(c("missing", "missing", "missing"))).toBe(95); expect(risk(c("supported"), false)).toBe(30); });
  it("clocks", () => { const p = policy(freshState()); expect(fmtDT(dueAt(DEMO_NOW, "standard", p))).toBe("Mon Jan 18, 9:00 AM"); expect(fmtDT(dueAt(DEMO_NOW, "expedited", p))).toBe("Thu Jan 14, 9:00 AM"); expect(houston("2027-01-11", "09:00")).toBe(DEMO_NOW); expect(fmtDT(houston("2027-07-01", "09:00"))).toBe("Thu Jul 1, 9:00 AM"); });
  it("appeal", () => { const d = denialDates("2027-01-08"); expect([fmtD(d.peer_by), fmtD(d.appeal_by)]).toEqual(["Fri Jan 15", "Sun Mar 14"]); expect(addDays("2027-01-08", 65)).toBe("2027-03-14"); expect(addBusinessDays("2027-01-15", 1)).toBe("2027-01-18"); });
});
describe("journeys", () => {
  it("opens with the stated numbers", () => { const m = metrics(freshState()); expect([m.complete, m.sent, m.pct, m.open, m.nextHours, m.missed]).toEqual([6, 8, 75, 3, 25, 0]); expect(freshState().messages.filter((x) => x.status === "unread")).toHaveLength(6); State.parse(freshState()); });
  it("user journey", () => {
    let s = readOffline(freshState(), "coordinator", "msg-walter"); expect(s.proposals.at(-1)!.kb_ids).toEqual(["KB-1 v1", "KB-2 v1", "KB-3 v1"]);
    const id = R(s, "walter").id; s = submit(submit(s, "coordinator", id, true), "coordinator", id); let m = metrics(s); expect([m.complete, m.sent, m.pct, m.open]).toEqual([7, 9, 78, 4]);
    s = receiveAgain(s, "coordinator", "msg-walter"); s = moveClock(s, "coordinator"); expect(fmtDT(s.now)).toBe("Tue Jan 12, 9:00 AM");
    s = readOffline(s, "coordinator", "msg-omar"); s = sendReply(s, "coordinator", s.replies[0].id, s.replies[0].text); expect(s.replies[0].sent_at).toBe(s.now); expect(metrics(s).open).toBe(4);
    const chain = s.audit_events.filter((a) => a.correlation_id === "case-walter").map((a) => a.action); expect(chain).toEqual(["order.received", "proposal.created", "request.approved", "submission.failed", "submission.sent", "message.repeat_ignored"]);
  });
  it("admin journey", () => {
    let s = changePolicy(freshState(), "administrator", { min_weeks: 10 }); s = readOffline(s, "coordinator", "msg-walter"); const r = R(s, "walter");
    expect([r.criteria[0].status, r.criteria[0].detail, r.risk, r.kb_version]).toEqual(["not_met", "8 of 10 weeks", 50, 2]); expect(() => submit(s, "coordinator", r.id)).toThrow(/blocked/); expect(s.requests.filter((x) => x.submitted_at).every((x) => x.kb_version === 1)).toBe(true);
    s = setSwitch(s, "administrator", "ai", false); expect(s.audit_events.map((a) => a.action)).toEqual(expect.arrayContaining(["policy.changed", "switch.changed"]));
  });
  it("addendum clears a thin note", () => { let s = useNote(freshState(), "coordinator", "msg-walter", THIN_NOTE, "thin"); s = readOffline(s, "coordinator", "msg-walter"); s = signAddendum(s, "doctor", R(s, "walter").id, "PT 10/19 to 12/14"); s = readOffline(s, "system", "msg-walter"); expect(R(s, "walter").risk).toBe(10); expect(s.tasks.filter((t) => t.kind === "doctor_question" && t.status === "open")).toHaveLength(0); });
  it("appeal is signed, then sent", () => { let s = readOffline(freshState(), "coordinator", "msg-rosa"); const p = s.replies[0]; expect(() => sendAppeal(s, "coordinator", p.id)).toThrow(/sign first/); s = signAppeal(s, "doctor", p.id, p.text); s = sendAppeal(s, "coordinator", p.id); expect(s.replies[0].sent_at).toBeTruthy(); });
  it("approval letter and memory", () => { let s = readOffline(freshState(), "coordinator", "msg-helen"); s = recordApproval(s, "coordinator", "msg-helen"); expect([R(s, "helen").status, R(s, "helen").valid_to]).toEqual(["approved", "2027-03-12"]); s = remember(s, "coordinator"); expect(s.memories.at(-1)!.text).toContain("visit dates"); });
  it("expedited draft can be submitted", () => { let s = supportExpedited(freshState(), "doctor", "req-grace"); s = submit(s, "coordinator", "req-grace"); expect(fmtDT(R(s, "grace").due_at!)).toBe("Thu Jan 14, 9:00 AM"); });
});
describe("edge cases", () => {
  it("72100 is not required", () => { const a = assess(freshState(), parse("Order lumbar X-ray 72100. Leg pain. Signed"), { kind: "order" }); expect([a.outcome, a.criteria]).toEqual(["Not required", null]); });
  it("second active request is refused and linked", () => { const s = freshState(); s.messages.push({ ...s.messages[0], id: "m2", external_id: "x2", patient_id: "leon", order_id: "ord-new" }); const n = readOffline(s, "coordinator", "m2"); expect(n.proposals.at(-1)!.outcome).toMatch(/Refused/); expect(n.proposals.at(-1)!.request_id).toBe("req-leon"); expect(n.requests).toHaveLength(9); });
  it("unknown reference makes a staff task", () => { const s = freshState(); const m = s.messages.find((x) => x.id === "msg-omar")!; m.text = m.text.replace("20388", "99999"); expect(readOffline(s, "coordinator", "msg-omar").tasks.some((t) => t.kind === "unknown_reference")).toBe(true); });
  it("appeal without proof asks the doctor", () => { const s = freshState(); s.documents = []; const n = readOffline(s, "coordinator", "msg-rosa"); expect(n.replies[0].text).toBe(""); expect(() => signAppeal(n, "doctor", n.replies[0].id, "x".repeat(40))).toThrow(/no proof/); });
  it("negation", () => { for (const t of [WALTER_NOTE, "Denies loss of bowel control.", "No numbness between the legs", "No puede dormir. Sin pérdida de control de esfínteres"]) expect(emergencyCheck(t)).toBeNull(); expect(emergencyCheck("No relief from PT, but numb in the groin")).toBeTruthy(); expect(emergencyCheck("No puede orinar")).toBeTruthy(); expect(parse("Leg pain. No PT yet. SLR negative. MRI L-spine w/o. Not signed")).toMatchObject({ therapy: "none", exam_finding: false, signed: false }); });
  it("AI cannot clear an emergency or invent evidence", () => { const f = { ...parse("Leg pain"), intent: "status_question" as const, confidence: 0.9 }; expect(withSafety(f, "Numb between the legs").intent).toBe("emergency"); expect(outputProblems({ ...f, evidence: [{ field: "therapy", quote: "eight weeks of PT" }] }, "Leg pain")).not.toHaveLength(0); expect(outputProblems({ ...f, draft: "Hi {ssn}" }, "Leg pain")).toContain("unknown placeholder"); });
  it("AI dates must be written in the message", () => { const t = EVALS[0].text, f = parse(t); expect(outputProblems(f, t)).toEqual([]); expect(outputProblems({ ...f, start: "2026-09-01" }, t)).toContain("start is not a date in the message"); for (const e of EVALS) expect(outputProblems(parse(e.text), e.text)).toEqual([]); });
  it("leg pain and signature need evidence words", () => { const t = EVALS[0].text, f = parse(t); for (const k of ["leg_pain", "signed"]) expect(outputProblems({ ...f, evidence: f.evidence.filter((e) => e.field !== k) }, t)).toContain("a fact has no evidence words"); });
  it("a status question is answered from the record", () => { const s = freshState(), t = "What is the status of BMA-20384?"; const a = assess(s, parse(t), { kind: "patient", record: recordFor(s, t) }); expect(a.reason).toContain("BMA-20384 was sent Tue Jan 5, 10:00 AM and is pending. Decision due Tue Jan 12, 10:00 AM"); expect(assess(s, parse("Any update?"), { kind: "patient" }).reason).toMatch(/No request on file/); });
  it("a letter written as if from the payer is not used", () => { const n = ["reference", "dates"]; expect(usableDraft("Dear {patient}, we received request {reference}. Please provide the therapy notes for {dates} before {deadline}.", n)).toBe(false); expect(usableDraft("Dear {reference}, the notes for {patient} are attached, {dates}. [Medical Practice]", n)).toBe(false); expect(usableDraft("The therapy notes for {patient}, {reference}, are attached, covering {dates}.", n, "payer_denial")).toBe(false); expect(usableDraft("About {patient}, request {reference}: the therapy notes are attached and cover {dates}.", n)).toBe(true); });
  it("redaction", () => { const t = redact("Walter Jennings, member ID A12345, call 713-555-0142. " + WALTER_NOTE + " BMA-20391", ["Walter Jennings"]); for (const x of ["Walter", "Jennings", "12345", "0142", "Raman", "67M", "20391"]) expect(t).not.toContain(x); expect(t).toContain("10/19 to 12/14"); });
  it("retention", () => { const s = freshState(); s.now += 200 * 86400000; s.requests.forEach((r) => { if (r.patient_id === "walter") r.decided_at = DEMO_NOW; }); const kept = purge(s).messages.map((m) => m.id); expect(kept).not.toContain("msg-rosa"); expect(kept).toContain("msg-omar"); });
  it("old therapy outside six months does not count", () => expect(criteria(parse("PT 1/5/2026 to 3/5/2026"), policy(freshState()), DEMO_NOW)[0].status).toBe("not_met"));
});
describe("roles", () => {
  const all: Role[] = ["coordinator", "doctor", "administrator"];
  it("each role can do only its own actions", () => { for (const [a, roles] of Object.entries(PERMS)) for (const r of all) { const run = () => write(freshState(), r, a as keyof typeof PERMS, "t", () => {}); if ((roles as string[]).includes(r)) expect(run).not.toThrow(); else expect(run).toThrow(Refused); } });
  it("clinical actions are doctor only, settings admin only", () => { expect(all.filter((r) => can(r, "request.expedite"))).toEqual(["doctor"]); expect(all.filter((r) => can(r, "appeal.sign"))).toEqual(["doctor"]); expect(all.filter((r) => can(r, "policy.change"))).toEqual(["administrator"]); expect(can("doctor", "request.submit")).toBe(false); });
  it("a refused write changes nothing", () => { const s = freshState(), j = JSON.stringify(s); expect(() => supportExpedited(s, "coordinator", "req-grace")).toThrow(Refused); expect(() => doneTask(s, "coordinator", "task-grace")).toThrow(); expect(JSON.stringify(s)).toBe(j); });
});
