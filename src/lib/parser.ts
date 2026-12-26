/** Offline AI: a rules parser for English and Spanish, with negation. No language model. */
import { Facts } from "./types";
import { DEMO_NOW, isoDate } from "./clock";

const MONTHS: Record<string, number> = {};
["january|jan|enero", "february|feb|febrero", "march|mar|marzo", "april|apr|abril", "may|mayo", "june|jun|junio", "july|jul|julio", "august|aug|agosto", "september|sept|sep|septiembre", "october|oct|octubre", "november|nov|noviembre", "december|dec|diciembre"].forEach((g, i) => g.split("|").forEach((n) => (MONTHS[n] = i + 1)));
const MN = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12 };

/** Lower case, no accents, same length, so positions still point into the original text. */
const norm = (t: string) => [...t].map((c) => (c === "’" ? "'" : c.length > 1 ? "  " : (c.normalize("NFD")[0] ?? c).toLowerCase().slice(0, 1))).join("");

type D = { iso: string; i: number; end: number };
/** Every date written in a message. AI dates that are not in this list are rejected. */
export const datesIn = (text: string, now = DEMO_NOW) => dates(norm(text), isoDate(now)).map((d) => d.iso);
function dates(n: string, today: string): D[] {
  const out: D[] = [];
  const add = (y: string | undefined, m: number, d: number, i: number, len: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    const md = `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    let year = y ? Number(y.length === 2 ? "20" + y : y) : Number(today.slice(0, 4));
    if (!y && `${year}-${md}` > today) year--; // no year: latest occurrence before the demo date
    const iso = `${year}-${md}`;
    if (new Date(iso + "T12:00:00Z").toISOString().slice(0, 10) === iso) out.push({ iso, i, end: i + len });
  };
  for (const m of n.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g)) add(m[3], +m[1], +m[2], m.index, m[0].length);
  for (const m of n.matchAll(new RegExp(`\\b(${MN})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b`, "g"))) add(m[3], MONTHS[m[1]], +m[2], m.index, m[0].length);
  for (const m of n.matchAll(new RegExp(`\\b(\\d{1,2}) de (${MN})(?: (?:de|del) (\\d{4}))?\\b`, "g"))) add(m[3], MONTHS[m[2]], +m[1], m.index, m[0].length);
  return out.sort((a, b) => a.i - b.i);
}
const NEG = /\b(no|not|denies|denied|without|never|sin|niega|ningun|ninguna|nunca|negative for|hasn't|didn't)\b/;
function sentence(n: string, i: number): [number, number] {
  let a = i, b = i;
  while (a > 0 && !(/[.!?\n]/.test(n[a - 1]) && /\s|$/.test(n[a] ?? ""))) a--;
  while (b < n.length && !(/[.!?\n]/.test(n[b]) && (b + 1 >= n.length || /\s/.test(n[b + 1])))) b++;
  return [a, b];
}
function negated(n: string, i: number) {
  const [a] = sentence(n, i);
  const clause = n.slice(a, i).split(/[,;]|\bbut\b|\bpero\b/).pop() ?? "";
  return NEG.test(clause);
}

const EMERGENCY = [
  /\bnumb\w*[^.]{0,25}\b(between (the|her|his|my|their) legs|groin|saddle)/g, /\bsaddle (anesthesia|numbness)/g, /\b(entumec|adormec)\w*[^.]{0,30}(entre las piernas|ingle)/g,
  /\b(can't|cant|cannot|can not|unable to|inability to|no puede|no puedo)\b[^.]{0,14}\b(pee|urinate|pass urine|orinar)/g,
  /\b(loss of|lost|losing)\b[^.]{0,14}\b(bowel|bladder)/g, /\bincontinen\w*/g, /\b(perdida de|perdio el|perdi el) control[^.]{0,20}(intestin|esfinter|vejiga|heces)\w*/g,
  /\b(can't|cant|cannot|can not|unable to|no puede|no puedo)\b[^.]{0,12}\b(move|mover)\b[^.]{0,15}\b(legs?|piernas?)/g, /\bsudden\w*[^.]{0,20}paraly\w*/g, /\blegs?\b[^.]{0,12}\bparaly[sz]ed/g, /\bparalisis[^.]{0,15}(subita|repentina)/g,
];
export function emergencyCheck(text: string): string | null {
  const n = norm(text);
  for (const re of EMERGENCY) for (const m of n.matchAll(re)) if (!negated(n, m.index)) return text.slice(m.index, m.index + m[0].length);
  return null;
}

export function blankFacts(): Facts {
  return { intent: "unclear", emergency: false, emergency_words: null, service: null, therapy: "none", start: null, end: null, weeks: null, leg_pain: false, exam_finding: false, xray_date: null, signed: false, worsening_weakness: false, notice_date: null, respond_by: null, valid_to: null, denial_reason: null, evidence: [], draft: "", confidence: 0.4 };
}

export function parse(text: string, now = DEMO_NOW): Facts {
  const n = norm(text), today = isoDate(now), f = blankFacts(), ds = dates(n, today);
  const ev = (field: Facts["evidence"][number]["field"], a: number, b: number) => { const quote = text.slice(a, b).trim(); if (quote && f.evidence.length < 16) f.evidence.push({ field, quote }); };
  const first = (re: RegExp) => { for (const m of n.matchAll(new RegExp(re, "g"))) if (!negated(n, m.index)) return m; return null; };

  // Therapy: dates beat stated weeks, stated weeks beat a bare mention.
  const rank = { none: 0, mentioned: 1, weeks: 2, dated: 3 };
  for (const m of n.matchAll(/\b(pt|physical therapy|physiotherapy|conservative therapy|fisioterapia|terapia fisica)\b/g)) {
    if (negated(n, m.index)) continue;
    const [a, b] = sentence(n, m.index);
    const inS = ds.filter((d) => d.i >= a && d.end <= b);
    let hit: keyof typeof rank = "mentioned", s = m.index, e = m.index + m[0].length, v: Partial<Facts> = {};
    const p = inS.findIndex((d, i) => inS[i + 1] && /^\s*(to|through|thru|until|and|-|–|al?|hasta( el)?)( el)?\s*$/.test(n.slice(d.end, inS[i + 1].i)));
    const w = n.slice(a, b).match(/\b(\d{1,2}|[a-z]+) ?(weeks?|wks?|semanas?)\b/);
    const wn = w ? (NUM[w[1]] ?? Number(w[1])) : NaN;
    if (p >= 0) { hit = "dated"; v = { start: inS[p].iso, end: inS[p + 1].iso }; s = Math.min(s, inS[p].i); e = Math.max(e, inS[p + 1].end); }
    else if (w && !Number.isNaN(wn)) { hit = "weeks"; v = { weeks: wn }; const at = a + w.index!; s = Math.min(s, at); e = Math.max(e, at + w[0].length); }
    if (rank[hit] > rank[f.therapy]) { Object.assign(f, { therapy: hit, start: null, end: null, weeks: null }, v); f.evidence = f.evidence.filter((x) => x.field !== "therapy"); ev("therapy", s, e); }
  }
  let m = first(/\bleg pain\b|\bpain[^.]{0,30}\blegs?\b|\bsciatica\b|\bradicular pain\b|\bdolor[^.]{0,20}\bpiernas?\b|\bciatica\b/);
  if (m) { f.leg_pain = true; ev("leg_pain", m.index, m.index + m[0].length); }
  for (const x of n.matchAll(/\b(slr|straight[- ]leg[- ]rais\w*|elevacion de (la )?pierna( recta| extendida)?|lasegue)\b/g)) {
    const [a, b] = sentence(n, x.index); const s = n.slice(a, b);
    if (/\+|\bpositiv\w*/.test(s) && !/\bnegativ\w*|\bnot positive/.test(s)) { f.exam_finding = true; ev("exam_finding", a, b); break; }
  }
  for (const x of n.matchAll(/\b(xr|x-?rays?|x ray|radiograf\w*)\b/g)) {
    if (negated(n, x.index)) continue;
    const [a, b] = sentence(n, x.index); const d = ds.find((d) => d.i > x.index && d.end <= b) ?? ds.find((d) => d.i >= a && d.end <= b);
    if (d) { f.xray_date = d.iso; ev("xray", Math.min(x.index, d.i), Math.max(d.end, x.index + x[0].length)); break; }
  }
  m = first(/\b(signed|firmad[oa])\b/); if (m) { f.signed = true; ev("signed", m.index, m.index + m[0].length); }
  m = first(/\bweakness\b[^.]{0,40}\b(worse|worsening|progress\w*)|\b(worse|worsening|progressive)\b[^.]{0,20}\bweakness|\bdebilidad\b[^.]{0,40}\b(peor|empeora\w*|progresiva)/);
  if (m) { f.worsening_weakness = true; ev("weakness", m.index, m.index + m[0].length); }
  const code = n.match(/\b7\d{4}\b/);
  if (code) f.service = code[0];
  else if (/\b(mri|resonancia)\b[^.]{0,40}\b(l-?spine|lumbar)|\blumbar\b[^.]{0,15}\bmri\b/.test(n) && !/\bw\/ contrast|\bwith contrast|\bcon contraste/.test(n)) f.service = "72148";

  // Intent
  const emerg = emergencyCheck(text);
  const dateAfter = (re: RegExp) => { const k = n.match(re); return k ? ds.find((d) => d.i >= k.index! + k[0].length - 1 && d.i - (k.index! + k[0].length) < 30) : undefined; };
  let intent: Facts["intent"] = "unclear", pm: RegExpMatchArray | null;
  if (emerg) { intent = "emergency"; f.emergency = true; f.emergency_words = emerg; f.evidence.push({ field: "emergency", quote: emerg }); }
  else if ((pm = n.match(/\badditional information|\bmore information (is )?(needed|required)|\binformacion adicional/))) {
    intent = "payer_info"; const d = dateAfter(/\b(by|before|antes del?|para el)\b/);
    if (d) {
      const t = n.slice(d.end, d.end + 18).match(/(\d{1,2}):(\d{2}) ?([ap])\.?m/);
      const h = t ? (Number(t[1]) % 12) + (t[3] === "p" ? 12 : 0) : 17;
      f.respond_by = `${d.iso}T${String(h).padStart(2, "0")}:${t ? t[2] : "00"}`;
      ev("payer", pm.index!, d.end + (t ? t.index! + t[0].length : 0));
    } else ev("payer", pm.index!, pm.index! + pm[0].length);
  } else if ((pm = n.match(/^denied\b|\b(request|authorization|\w+-\d+)\b[^.]{0,30}\b(is |was )?(denied|not approved)|\bdenial\b|\bdenegad[oa]\b/))) {
    intent = "payer_denial"; f.notice_date = (dateAfter(/\b(notice|dated|aviso)\b/) ?? ds[0])?.iso ?? null;
    const r = n.match(/\btherapy not documented\b/); f.denial_reason = r ? "therapy not documented" : "not stated";
    ev("payer", pm.index!, pm.index! + pm[0].length); if (r) ev("payer", r.index!, r.index! + r[0].length);
    if (r && f.therapy === "mentioned") f.therapy = "none";
  } else if ((pm = n.match(/\b(is |was |been )?approved\b|\bapproval\b|\baprobad[oa]\b/)) && !/\bnot approved|\bapprove(d)? (it|this|every)/.test(n) && !/\?/.test(n)) {
    intent = "payer_approval"; f.valid_to = dateAfter(/\bvalid (to|through|until|thru)\b/)?.iso ?? null; ev("payer", pm.index!, pm.index! + pm[0].length);
  } else if (/\b(should|can|debe|debo|puede)\b[^.?]{0,20}\b(take|stop|increase|start|tomar|dejar|aumentar)\b|\bdos(e|age|is)\b/.test(n) && !f.service) intent = "treatment_question";
  else if (/\b(status|any (update|news)|heard back|estado de)\b/.test(n) && /\?|\bstatus of\b/.test(n)) intent = "status_question";
  else if (f.service) intent = "new_request";
  f.intent = intent; f.confidence = intent === "unclear" ? 0.4 : 0.9;
  return f;
}
