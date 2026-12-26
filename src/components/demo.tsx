"use client";
import { Page } from "./ui";
export function Demo({ name, lead, can, steps, href, as }: { name: string; lead: string; can: string[]; steps: string[]; href: string; as: string }) {
  return <Page title={`You are now ${name}`} lead={lead}><div className="flex flex-wrap gap-3"><a className="btn pri" href={`${href}?fresh=1&as=${as}`}>Start with fresh sample data</a><a className="btn" href={`${href}?as=${as}`}>Continue with current data</a></div>
    <div className="mt-6 grid gap-4 md:grid-cols-2"><section className="card prose"><h2>What {name.split(" ").slice(0, 2).join(" ")} can do</h2><ul>{can.map((c) => <li key={c}>{c}</li>)}</ul></section><section className="card prose"><h2>Try this</h2><ol>{steps.map((c) => <li key={c}>{c}</li>)}</ol></section></div></Page>;
}
