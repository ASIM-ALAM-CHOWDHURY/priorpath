"use client";
import Link from "next/link";
import { can, doneTask, nameOf } from "@/lib/actions";
import { metrics } from "@/lib/rules";
import { PERSONA } from "@/lib/labels";
import { useStore } from "@/components/store";
import { Empty, Tag } from "@/components/ui";
import type { Task } from "@/lib/types";
export default function Today() {
  const { s, role, act, setOpen } = useStore(), m = metrics(s), me = s.users.find((u) => u.id === PERSONA[role])!;
  const open = s.tasks.filter((t) => t.status === "open"), mine = open.filter((t) => t.assigned_to === me.id), rest = open.filter((t) => t.assigned_to !== me.id);
  const href = (t: Task) => t.kind === "ai_alert" ? "/audit" : t.kind.includes("appeal") ? "/app/appeals" : t.level ? "/app/deadlines" : t.entity_id?.startsWith("msg") ? `/app/inbox?open=${t.entity_id}` : t.kind === "answer_payer" ? "/app/inbox?open=msg-" + t.patient_id : `/app/requests?open=${t.entity_id}`;
  const stats: [string, string, string, string, boolean?][] = [["Complete on first submission", `${m.complete} of ${m.sent}`, `${m.pct}%. Complete requests ÷ sent requests`, "/app/requests"], ["Open requests", String(m.open), "Sent, with no payer decision", "/app/requests"], ["Next deadline", m.nextHours === null ? "None" : `${m.nextHours} hours`, m.next ? `${nameOf(s, m.next.request.patient_id)}. Due time − demo clock` : "Nothing is waiting", "/app/deadlines"], ["Missed deadlines", String(m.missed), "Due time passed with no answer", "/app/deadlines", m.missed > 0]];
  const row = (t: Task, act2: boolean) => <li key={t.id} className={`card ${t.kind === "emergency" || t.level === 2 ? "!border-red" : ""}`}><div className="flex flex-wrap gap-2">{t.kind === "emergency" && <Tag tone="red">Emergency</Tag>}{t.level > 0 && <Tag tone={t.level === 2 ? "red" : "warn"}>Level {t.level}</Tag>}<Tag>For {s.users.find((u) => u.id === t.assigned_to)?.name}</Tag></div><p className="mt-2">{t.text}</p><div className="mt-2 flex flex-wrap gap-2"><Link className="btn" href={href(t)} onClick={() => setOpen(new URLSearchParams(href(t).split("?")[1]).get("open"))}>Open record</Link>{act2 && can(role, "task.done") && <button className="btn" onClick={() => act((st, r) => doneTask(st, r, t.id), "Marked as handled.")}>Mark handled</button>}</div></li>;
  return <><h1>Today</h1><p className="mt-1 text-mute">Bayou Spine & Joint, Houston. Signed in as {me.name}.</p>
    <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([k, v, f, h, bad]) => <Link href={h} key={k} className="card flex flex-col hover:border-navy"><dt className="text-sm font-semibold text-mute">{k}</dt><dd className={`num mt-1 text-2xl font-bold ${bad ? "text-red" : "text-navy"}`}>{v}</dd><dd className="mt-1 text-sm text-mute">{f}</dd></Link>)}</dl>
    <h2 className="mt-8">Your tasks</h2><ul className="mt-3 space-y-3">{mine.length ? mine.map((t) => row(t, true)) : <li><Empty>No tasks for you. <Link className="lnk" href="/app/inbox">Read the inbox</Link></Empty></li>}</ul>
    {rest.length > 0 && <><h2 className="mt-8">Waiting for others</h2><ul className="mt-3 space-y-3">{rest.map((t) => row(t, role === "administrator"))}</ul></>}</>;
}
