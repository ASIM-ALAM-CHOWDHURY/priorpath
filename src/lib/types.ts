import { z } from "zod";
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const base = { id: z.string().min(1), practice_id: z.literal("bayou"), created_at: z.number() };
const rec = <T extends z.ZodRawShape>(s: T) => z.object({ ...base, ...s });

export const Role = z.enum(["coordinator", "doctor", "administrator"]);
export type Role = z.infer<typeof Role>;
export type Actor = Role | "system";

export const INTENTS = ["new_request", "payer_info", "payer_denial", "payer_approval", "status_question", "treatment_question", "emergency", "unclear"] as const;
export const EVIDENCE_FIELDS = ["therapy", "leg_pain", "exam_finding", "xray", "signed", "weakness", "emergency", "payer", "other"] as const;
export const Facts = z.object({
  intent: z.enum(INTENTS),
  emergency: z.boolean(),
  emergency_words: z.string().nullable(),
  service: z.string().nullable(),
  therapy: z.enum(["dated", "weeks", "mentioned", "none"]),
  start: iso.nullable(), end: iso.nullable(),
  weeks: z.number().min(0).max(520).nullable(),
  leg_pain: z.boolean(), exam_finding: z.boolean(),
  xray_date: iso.nullable(), signed: z.boolean(), worsening_weakness: z.boolean(),
  notice_date: iso.nullable(),
  respond_by: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable(),
  valid_to: iso.nullable(), denial_reason: z.string().max(200).nullable(),
  evidence: z.array(z.object({ field: z.enum(EVIDENCE_FIELDS), quote: z.string().max(400) })).max(16),
  draft: z.string().max(1200),
  confidence: z.number().min(0).max(1),
});
export type Facts = z.infer<typeof Facts>;

export const CStatus = z.enum(["supported", "unclear", "missing", "not_met", "waived"]);
export type CStatus = z.infer<typeof CStatus>;
export const Criterion = z.object({ id: z.enum(["C1", "C2", "C3", "C4"]), label: z.string(), status: CStatus, detail: z.string(), quotes: z.array(z.string()) });
export type Criterion = z.infer<typeof Criterion>;
export const Mode = z.enum(["Live AI", "Offline AI"]);
export type Mode = z.infer<typeof Mode>;

export const User = rec({ name: z.string(), role: z.enum(["coordinator", "doctor", "administrator", "read_only"]) });
export const Patient = rec({ name: z.string(), member_id_masked: z.string().regex(/^\*+\d{4}$/) });
export const Eligibility = rec({ patient_id: z.string(), active_to: iso, in_network: z.boolean() });
export const Order = rec({ patient_id: z.string(), cpt: z.string(), icd10: z.string() });
export const Doc = rec({ patient_id: z.string(), kind: z.enum(["therapy_notes", "addendum", "xray_report"]), from_date: iso.nullable(), to_date: iso.nullable(), text: z.string().max(1500) });
export const Message = rec({ external_id: z.string(), kind: z.enum(["order", "patient", "fax", "letter"]), patient_id: z.string().nullable(), order_id: z.string().nullable(), subject: z.string(), text: z.string().max(1000), status: z.enum(["unread", "read", "done"]) });
export const Proposal = rec({ message_id: z.string(), facts: Facts, evidence: z.array(z.string()), confidence: z.number(), kb_ids: z.array(z.string()), mode: Mode, outcome: z.string(), reason: z.string(), draft: z.string(), request_id: z.string().nullable(), decided_by: z.string().nullable() });
export const Request = rec({
  order_id: z.string(), patient_id: z.string(), cpt: z.string(), reference: z.string().nullable(), urgency: z.enum(["standard", "expedited"]), supported_by: z.string().nullable(),
  criteria: z.array(Criterion).length(4), risk: z.number().min(10).max(95), kb_version: z.number().int(), complete: z.boolean(), via: z.enum(["portal", "fax"]),
  submitted_at: z.number().nullable(), due_at: z.number().nullable(), approved_by: z.string().nullable(), valid_to: iso.nullable(), decided_at: z.number().nullable(), status: z.enum(["draft", "pending", "approved", "denied"]),
});
export const Submission = rec({ request_id: z.string(), key: z.string(), result: z.enum(["failed", "success"]) });
export const Reply = rec({ request_id: z.string(), kind: z.enum(["info", "appeal"]), text: z.string(), respond_by: z.number().nullable(), peer_by: iso.nullable(), appeal_by: iso.nullable(), document_ids: z.array(z.string()), signed_by: z.string().nullable(), sent_at: z.number().nullable() });
export const Task = rec({ kind: z.string(), level: z.number().int().min(0).max(2), patient_id: z.string().nullable(), entity_id: z.string().nullable(), text: z.string(), assigned_to: z.string(), status: z.enum(["open", "done"]) });
export const Settings = rec({ switches: z.object({ letters: z.boolean(), escalation: z.boolean(), ai: z.boolean(), rules_only: z.boolean() }) });
export const Kb = rec({ key: z.string(), version: z.number().int(), title: z.string(), text: z.string(), values: z.record(z.string(), z.number()) });
export const Memory = rec({ kind: z.enum(["case", "payer"]), request_id: z.string().nullable(), text: z.string(), expires_at: z.number().nullable() });
export const AiRun = rec({ redacted_input: z.string(), output: z.string(), mode: Mode, model: z.string(), latency_ms: z.number(), valid: z.boolean(), note: z.string() });
export const Audit = rec({ actor: z.string(), role: z.string(), action: z.string(), entity_id: z.string(), before: z.string().nullable(), after: z.string().nullable(), correlation_id: z.string(), at: z.number() });

export const State = z.object({
  schema: z.literal(3), now: z.number(), seq: z.number(), next_ref: z.number(),
  users: z.array(User), patients: z.array(Patient), eligibility: z.array(Eligibility), orders: z.array(Order), documents: z.array(Doc), messages: z.array(Message),
  proposals: z.array(Proposal), requests: z.array(Request), submissions: z.array(Submission), replies: z.array(Reply), tasks: z.array(Task), settings: Settings,
  kb_entries: z.array(Kb), memories: z.array(Memory), ai_runs: z.array(AiRun), audit_events: z.array(Audit),
}).superRefine((s, c) => {
  const dup = (xs: string[]) => xs.find((x, i) => xs.indexOf(x) !== i);
  const bad = (m: string) => c.addIssue({ code: "custom", message: m });
  if (dup(s.messages.map((m) => m.external_id))) bad("Duplicate message ID");
  if (dup(s.requests.filter((r) => r.status === "draft" || r.status === "pending").map((r) => r.patient_id + r.cpt))) bad("Second active request for one patient and code");
  if (dup(s.submissions.filter((x) => x.result === "success").map((x) => x.key))) bad("Submission key already used");
});
export type State = z.infer<typeof State>;
export type Request = z.infer<typeof Request>;
export type Message = z.infer<typeof Message>;
export type Proposal = z.infer<typeof Proposal>;
export type Reply = z.infer<typeof Reply>;
export type Task = z.infer<typeof Task>;
export type AiRun = z.infer<typeof AiRun>;
export type Doc = z.infer<typeof Doc>;
