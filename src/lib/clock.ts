export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const TZ = "America/Chicago";
/** Monday, January 11, 2027, 9:00 AM in Houston (CST, UTC-6). */
export const DEMO_NOW = Date.UTC(2027, 0, 11, 15, 0);

/** Houston wall-clock time to epoch ms, correct on both sides of a daylight-saving change. */
export function houston(date: string, time = "00:00"): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  for (const off of [6, 5]) {
    const t = guess + off * HOUR;
    if (isoDate(t) === date && hhmm(t) === time) return t;
  }
  return guess + 6 * HOUR;
}
const parts = (t: number) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t).map((p) => [p.type, p.value]));
export function isoDate(t: number) { const p = parts(t); return `${p.year}-${p.month}-${p.day}`; }
function hhmm(t: number) { const p = parts(t); return `${p.hour}:${p.minute}`; }

export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY);
export function addBusinessDays(iso: string, n: number) {
  let d = iso;
  while (n > 0) { d = addDays(d, 1); const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w !== 0 && w !== 6) n--; }
  return d;
}
export function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
const f = (o: Intl.DateTimeFormatOptions, tz: string) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: tz });
/** "Mon Jan 18, 9:00 AM" */
export const fmtDT = (t: number) => `${fmtD(isoDate(t))}, ${f({ hour: "numeric", minute: "2-digit" }, TZ).format(t).replace(/\u202f/g, " ")}`;
/** "Mon Jan 18" */
export const fmtD = (iso: string) => f({ weekday: "short", month: "short", day: "numeric" }, "UTC").format(Date.parse(iso + "T12:00:00Z")).replace(",", "");
/** "December 31, 2026" */
export const fmtLong = (iso: string) => f({ month: "long", day: "numeric", year: "numeric" }, "UTC").format(Date.parse(iso + "T12:00:00Z"));
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function timeLeft(due: number, now: number) {
  const h = Math.floor(Math.abs(due - now) / HOUR);
  if (due <= now) return `${plural(h, "hour")} overdue`;
  return h >= 48 ? `${plural(Math.floor(h / 24), "day")} left` : `${plural(h, "hour")} left`;
}
