"use client";
import { nameOf } from "@/lib/actions";
import { fmtDT, timeLeft } from "@/lib/clock";
import { level } from "@/lib/rules";
import { useStore } from "@/components/store";
import { RequestPanel } from "@/components/request-panel";
import { Empty, Kb, Tag } from "@/components/ui";
export default function Requests() {
  const { s, openId, setOpen } = useStore(), rank = { draft: 0, pending: 1, denied: 2, approved: 3 }, list = [...s.requests].sort((a, b) => rank[a.status] - rank[b.status] || (a.due_at ?? 0) - (b.due_at ?? 0)), sel = s.requests.find((r) => r.id === openId), prop = sel && s.proposals.filter((p) => p.request_id === sel.id).at(-1);
  return <><h1>Requests</h1><p className="mt-1 text-mute">Drafts first, then the nearest payer decision.</p><div className="mt-4 gap-5 lg:grid lg:grid-cols-[17rem_1fr]"><ul className={`space-y-2 ${sel ? "hidden lg:block" : ""}`}>{list.map((r) => <li key={r.id}><button className={`card w-full text-left hover:border-navy ${sel?.id === r.id ? "!border-navy" : ""}`} onClick={() => { setOpen(r.id); scrollTo(0, 0); }}><span className="flex items-center justify-between gap-2"><strong className="text-navy">{nameOf(s, r.patient_id)}</strong><Tag tone={r.status === "approved" ? "ok" : r.status === "denied" ? "warn" : "plain"}>{r.status[0].toUpperCase() + r.status.slice(1)}</Tag></span><span className="num block text-sm">{r.reference ?? "Not sent"}, risk {r.risk} {level(r.risk)}</span><span className={`num block text-sm ${r.status === "pending" && r.due_at! <= s.now ? "font-bold text-red" : "text-mute"}`}>{r.status === "pending" ? `${fmtDT(r.due_at!)}, ${timeLeft(r.due_at!, s.now)}` : r.status === "draft" ? (r.complete ? "Evidence complete" : "Evidence missing") : `Decided ${fmtDT(r.decided_at!)}`}</span></button></li>)}</ul>
    <div className={sel ? "" : "hidden lg:block"}>{sel ? <><button className="lnk lg:!hidden" onClick={() => setOpen(null)}>Back to requests</button><RequestPanel key={sel.id} id={sel.id} />{prop && <div className="mt-4 space-y-4"><div className="card"><h3>Source note</h3><p className="mt-1">{s.messages.find((m) => m.id === prop.message_id)?.text}</p></div><Kb ids={prop.kb_ids} /></div>}</> : <Empty>Open a request to see its proof, risk and deadline.</Empty>}</div></div></>;
}
