import { Page, Tag } from "@/components/ui";
import { CLAIMS } from "@/lib/claims";
import core from "@/data/claim-results.json";
import live from "@/data/live-results.json";
export const metadata = { title: "Features" };
export default function P() {
  const L = live as { id: string; pass: boolean }[];
  return <Page title="Features" lead="Each link opens the screen with fresh sample data. A feature says Built only if its test passed."><ul className="space-y-3">{CLAIMS.map((c) => { const t = core.find((x) => x.id === c.id)?.pass, l = L.find((x) => x.id === c.id), built = !!t && (l ? l.pass : true); return <li key={c.id} className="card"><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto">{c.id}. {c.title}</h2><Tag tone={built ? "ok" : "warn"}>{built ? "Built" : "Not built"}</Tag></div><dl className="mt-2 grid gap-2 md:grid-cols-3"><div><dt className="text-sm text-mute">Where</dt><dd>{c.where}</dd></div><div><dt className="text-sm text-mute">Do</dt><dd>{c.todo}</dd></div><div><dt className="text-sm text-mute">See</dt><dd>{c.see}</dd></div></dl><a className="btn pri mt-3" href={c.href}>Try it<span className="sr-only"> {c.title}</span></a></li>; })}</ul><p className="mt-4">Results with expected and actual values are at <a className="lnk" href="/audit">Audit</a>.</p></Page>;
}
