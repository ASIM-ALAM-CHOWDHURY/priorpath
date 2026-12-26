import { readFileSync } from "node:fs";
import path from "node:path";
import { Copy, Page } from "@/components/ui";
export const metadata = { title: "Build prompt" };
export const dynamic = "force-static";
export default function P() { const t = readFileSync(path.join(process.cwd(), "PROMPT.md"), "utf8"); return <Page title="Build prompt" lead="The exact prompt this product was built from."><Copy text={t} /><pre className="card mt-4 whitespace-pre-wrap font-sans text-[15px]">{t}</pre></Page>; }
