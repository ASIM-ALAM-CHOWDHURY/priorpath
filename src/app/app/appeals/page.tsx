"use client";
import Link from "next/link";
import { useState } from "react";
import { can, nameOf, sendAppeal, signAppeal } from "@/lib/actions";
import { fmtD, fmtDT } from "@/lib/clock";
import { useStore } from "@/components/store";
import { Empty, Tag } from "@/components/ui";
export default function Appeals() {
  const { s, role, act, setRole, setOpen } = useStore(), [text, setText] = useState<Record<string, string>>({}), list = s.replies.filter((r) => r.kind === "appeal"), waiting = s.requests.filter((r) => r.status === "denied" && !list.some((x) => x.request_id === r.id));
  return <><h1>Appeals</h1><p className="mt-1 text-mute">Dr. Raman signs. Then Maria sends. Appeal dates need local legal review.</p><ul className="mt-5 space-y-4">
    {waiting.map((r) => <li key={r.id} className="card"><h2>{nameOf(s, r.patient_id)}, {r.reference}</h2><p className="mt-1">Denied. The payer letter has not been read yet, so no appeal is drafted.</p><Link className="btn mt-3" href={`/app/inbox?open=msg-${r.patient_id}`} onClick={() => setOpen("msg-" + r.patient_id)}>Open the denial letter</Link></li>)}
    {list.map((p) => { const r = s.requests.find((x) => x.id === p.request_id)!, body = text[p.id] ?? p.text; return <li key={p.id} className="card"><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto">{nameOf(s, r.patient_id)}, {r.reference}</h2><Tag tone={p.sent_at ? "ok" : "warn"}>{p.sent_at ? "Sent (simulated)" : p.signed_by ? "Signed, ready to send" : "Waiting for Dr. Raman"}</Tag></div><p className="num mt-2">Peer-to-peer by <strong>{fmtD(p.peer_by!)}</strong>. Appeal by <strong>{fmtD(p.appeal_by!)}</strong>.</p>
      {!p.document_ids.length ? <p className="mt-3 rounded-lg bg-warnbg p-3 text-warn">No proof is on file. Dr. Raman has a task to send records.</p> : <><label htmlFor={p.id} className="mt-3 block font-semibold">Appeal letter</label><textarea id={p.id} className="field mt-1 min-h-44" maxLength={1200} disabled={!!p.signed_by || role !== "doctor"} value={body} onChange={(e) => setText({ ...text, [p.id]: e.target.value })} /><p className="mt-2 text-sm">Cites: {p.document_ids.map((d) => s.documents.find((x) => x.id === d)?.text).join(" ")}</p></>}
      {p.signed_by && <p className="mt-2 text-sm">Signed by {p.signed_by}.{p.sent_at && ` Sent ${fmtDT(p.sent_at)}.`}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{!p.signed_by && p.document_ids.length > 0 && (can(role, "appeal.sign") ? <button className="btn pri" onClick={() => act((st, ro) => signAppeal(st, ro, p.id, body), "Appeal signed. Maria can send it.")}>Sign</button> : <button className="btn" onClick={() => setRole("doctor")}>Be Dr. Raman</button>)}{p.signed_by && !p.sent_at && (can(role, "appeal.send") ? <button className="btn pri" onClick={() => act((st, ro) => sendAppeal(st, ro, p.id), "Appeal sent (simulated).")}>Send</button> : <button className="btn" onClick={() => setRole("coordinator")}>Be Maria</button>)}</div></li>; })}
    {!list.length && !waiting.length && <li><Empty>No denials to appeal.</Empty></li>}</ul></>;
}
