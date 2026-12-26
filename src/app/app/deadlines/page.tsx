"use client";
import Link from "next/link";
import { levelOf, moveClock, nameOf } from "@/lib/actions";
import { fmtDT, timeLeft } from "@/lib/clock";
import { deadlines } from "@/lib/rules";
import { useStore } from "@/components/store";
import { Empty, Tag } from "@/components/ui";
export default function Deadlines() {
  const { s, act, setOpen } = useStore(), ds = deadlines(s);
  return <><h1>Deadlines</h1><p className="mt-1 text-mute">24 hours before a payer decision is due, Maria gets a call task. After the due time, Angela gets a complaint to send.</p><button className="btn pri mt-4" onClick={() => act(moveClock, "Clock moved 24 hours.")}>Move clock 24 hours</button>{!s.settings.switches.escalation && <p className="mt-3 rounded-lg bg-warnbg p-3 text-warn">Escalation is switched off by the administrator.</p>}
    <ul className="mt-5 space-y-3">{ds.map((d) => { const l = d.kind === "decision" ? levelOf(s, d.request) : 0, over = d.at <= s.now, t = l ? s.tasks.filter((x) => x.entity_id === d.request.id && x.level === l).at(-1) : null; return <li key={d.id} className={`card ${over ? "!border-red" : ""}`}><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto">{nameOf(s, d.request.patient_id)}</h2>{l > 0 && <Tag tone={l === 2 ? "red" : "warn"}>Level {l}</Tag>}<Tag tone={over ? "red" : "plain"}>{timeLeft(d.at, s.now)}</Tag></div><p className="num mt-1">{d.label} {fmtDT(d.at)}. {d.request.reference}</p>{t && <div className="mt-2 rounded-lg bg-mist p-3"><strong>Assigned to {s.users.find((u) => u.id === t.assigned_to)?.name}</strong><p>{t.text}</p></div>}<Link className="lnk" href={`/app/requests?open=${d.request.id}`} onClick={() => setOpen(d.request.id)}>Open request</Link></li>; })}</ul>{!ds.length && <Empty>No deadlines are waiting.</Empty>}</>;
}
