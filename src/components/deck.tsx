"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Page } from "./ui";
export type Slide = { t: string; b: ReactNode; proj?: boolean };
export function Deck({ title, slides }: { title: string; slides: Slide[] }) {
  const [i, set] = useState(0), n = slides.length, s = slides[i];
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest?.(".scroll,input,textarea")) return; if (e.key === "ArrowRight") set((x) => Math.min(n - 1, x + 1)); if (e.key === "ArrowLeft") set((x) => Math.max(0, x - 1)); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [n]);
  return <Page title={title}><section aria-live="polite" aria-label={`Slide ${i + 1} of ${n}`} className="flex min-h-[27rem] flex-col rounded-2xl border border-navy bg-white p-5 sm:p-10"><p className="num text-sm text-mute">{i + 1} of {n}{s.proj && ". Projection"}</p><h2 className="mt-2 !text-2xl sm:!text-4xl">{s.t}</h2><div className="prose mt-5 text-lg">{s.b}</div></section>
    <div className="mt-3 flex items-center justify-between gap-2"><button className="btn" disabled={i === 0} onClick={() => set(i - 1)}>Previous</button><button className="btn pri" disabled={i === n - 1} onClick={() => set(i + 1)}>Next</button></div>
    <details className="mt-8" ><summary className="lnk">Read all slides on one page</summary><ol className="mt-3 space-y-4">{slides.map((x, k) => <li key={x.t} className="card"><h3>{k + 1}. {x.t}{x.proj && " (Projection)"}</h3><div className="prose mt-2">{x.b}</div></li>)}</ol></details></Page>;
}
export const T = ({ h, r }: { h: string[]; r: string[][] }) => <div className="scroll" tabIndex={0} role="region" aria-label="Table"><table><thead><tr>{h.map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{r.map((x) => <tr key={x.join()}>{x.map((c, i) => <td key={i} className="num">{c}</td>)}</tr>)}</tbody></table></div>;
