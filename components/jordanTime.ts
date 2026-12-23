/* Jordan time (Asia/Amman) for every day and period the reports and the home page count by (owner, 19 Dec 2026): a day
   is a Jordan calendar day wherever the merchant's browser is, so "today", "this month" and "1–15 December" are the
   same for him in Amman, on a trip abroad, in his files and on the server.

   Built from the time zone itself (Intl), never by adding 24 hours, so a clock change cannot move a day: Jordan has kept
   UTC+3 all year since October 2022, but older orders fall on days when its clocks moved (a day that began at 01:00, or
   one with 25 hours), and the zone's rules may change again. No React and no browser APIs beyond Intl, so the server
   and the tests use it too. */

export const JORDAN_TZ = "Asia/Amman";
const DAY = 86_400_000;
const HOUR = 3_600_000;

let parts: Intl.DateTimeFormat | null = null;
function fmt(): Intl.DateTimeFormat {
  parts ??= new Intl.DateTimeFormat("en-US", { timeZone: JORDAN_TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" });
  return parts;
}

/* Jordan's offset from UTC at a moment, in ms. Offsets change only on whole hours, so it is kept per UTC hour. */
const offsets = new Map<number, number>();
function offsetAt(t: number): number {
  const key = Math.floor(t / HOUR);
  const known = offsets.get(key);
  if (known !== undefined) return known;
  const at = key * HOUR;
  const p: Record<string, number> = {};
  for (const x of fmt().formatToParts(at)) if (x.type !== "literal") p[x.type] = Number(x.value);
  const off = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - at;
  if (offsets.size > 50_000) offsets.clear();
  offsets.set(key, off);
  return off;
}

/** The Jordan date and time of a moment: year, month (1–12), day, hour (0–23), minute, weekday (0 Sunday) */
export function jordanParts(t: number): { y: number; m: number; d: number; h: number; min: number; wd: number } {
  const local = new Date(t + offsetAt(t));
  return { y: local.getUTCFullYear(), m: local.getUTCMonth() + 1, d: local.getUTCDate(), h: local.getUTCHours(), min: local.getUTCMinutes(), wd: local.getUTCDay() };
}

/** The Jordan day a moment falls on, as a whole number (days since 1 January 1970 of that date) */
export const jordanDayNumber = (t: number): number => Math.floor((t + offsetAt(t)) / DAY);

/** How many Jordan days ago a moment was: 0 today, 1 yesterday (from one midnight to the next, never by 24 hours) */
export const jordanDaysAgo = (t: number, now = Date.now()): number => jordanDayNumber(now) - jordanDayNumber(t);

/** The Jordan date of a moment as YYYY-MM-DD */
export function jordanDayKey(t: number): string {
  const p = jordanParts(t);
  return isoOf(p.y, p.m, p.d);
}

const isoOf = (y: number, m: number, d: number) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The first moment of a Jordan day (ms). Month 1–12; a day or month past its end rolls over (31 April is 1 May, month
    0 is last December), as Date does. A day whose midnight was skipped by a clock change starts at its first hour; a day
    whose first hour came twice starts at the first one. */
export function jordanDayStart(y: number, m: number, d: number): number {
  const base = Date.UTC(y, m - 1, d);
  const target = Math.floor(base / DAY);
  let best = Infinity;
  for (const probe of [base - 12 * HOUR, base, base + 12 * HOUR]) {
    const t = base - offsetAt(probe);
    if (t < best && jordanDayNumber(t) === target && jordanDayNumber(t - 1) < target) best = t;
  }
  if (Number.isFinite(best)) return best;
  /* not found by the offsets around it (never seen in the zone's history): the first moment whose day is it, by halves */
  let lo = base - 30 * HOUR;
  let hi = base + 30 * HOUR;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (jordanDayNumber(mid) >= target) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** The first moment of a day given by its number (jordanDayNumber) */
export function dayNumberStart(n: number): number {
  const u = new Date(n * DAY);
  return jordanDayStart(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate());
}

/** A YYYY-MM-DD Jordan date's day number, or null when it is not a date */
export function dayNumberOfKey(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const u = new Date(t);
  return u.getUTCFullYear() === y && u.getUTCMonth() === mo - 1 && u.getUTCDate() === d ? Math.floor(t / DAY) : null;
}

/** A day number as YYYY-MM-DD */
export function keyOfDayNumber(n: number): string {
  const u = new Date(n * DAY);
  return isoOf(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate());
}

/** A Jordan day as a Date to write its name with (its noon in UTC, so writing it with timeZone "UTC" shows that date
    wherever the browser is). Use with JORDAN_DATE_STYLE. */
export const dateOfDayNumber = (n: number): Date => new Date(n * DAY + 12 * HOUR);
/** Writes a dateOfDayNumber's date as it is: add to an Intl.DateTimeFormat's options */
export const DAY_NUMBER_ZONE = { timeZone: "UTC" } as const;

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** A date as every reader sees it, wherever his browser is: a day on its own ("2027-01-31") is written as that very day,
    a moment as its day and hour in Jordan. The one way a page writes a date. */
export const jordanText = (v: string | number | Date, locale: string, style: Intl.DateTimeFormatOptions): string =>
  new Date(v).toLocaleString(locale, { ...style, timeZone: typeof v === "string" && DAY_ONLY.test(v) ? "UTC" : JORDAN_TZ });

/** A moment as the value of a date-and-time box (datetime-local), in Jordan time wherever the browser is; "" for none */
export function toJordanBox(v: string | number | Date | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  const t = new Date(v).getTime();
  if (Number.isNaN(t)) return "";
  const p = jordanParts(t);
  return `${isoOf(p.y, p.m, p.d)}T${String(p.h).padStart(2, "0")}:${String(p.min).padStart(2, "0")}`;
}

/** The moment a date-and-time box names, read as Jordan time (ISO); null when it is empty. What is no such date and time
    goes back as it is, so the server refuses it instead of taking it for an empty box. */
export function fromJordanBox(v: string): string | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return v;
  const base = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  /* around a clock change: the offset that gives back the same hour, the first of an hour that came twice */
  const at = [base - offsetAt(base - 12 * HOUR), base - offsetAt(base + 12 * HOUR)].sort((a, b) => a - b);
  return new Date(at.find((t) => toJordanBox(t) === m[0]) ?? at[0]).toISOString();
}

/** The same day `n` years before a YYYY-MM-DD day (29 February: the 28th in a year without one) */
export function yearsBefore(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return isoOf(y - n, m, Math.min(d, new Date(Date.UTC(y - n, m, 0)).getUTCDate()));
}

/** The last day of the year that starts on a YYYY-MM-DD day: 1 January to 31 December, 4 March to 3 March */
export function yearEnd(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y + 1, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Each Jordan day from `from` (included) to `to` (not included), as [its first moment, the next day's first moment,
    its day number]. Spans of more than `max` days stop there. */
export function jordanDays(span: { from: number; to: number }, max = 400): { from: number; to: number; day: number }[] {
  const out: { from: number; to: number; day: number }[] = [];
  if (!(span.to > span.from)) return out;
  let n = jordanDayNumber(span.from);
  let from = dayNumberStart(n);
  for (let i = 0; i < max && from < span.to; i++) {
    const to = dayNumberStart(n + 1);
    out.push({ from, to, day: n });
    n += 1;
    from = to;
  }
  return out;
}

/** An hour of the day in words (the same-day cut-off, the busiest hours): "1 pm" / «1 ظهرًا» */
export function hourWords(h: number, lang: "en" | "ar"): string {
  const n = h % 12 === 0 ? 12 : h % 12;
  if (lang === "en") return `${n} ${h >= 12 ? "pm" : "am"}`;
  return `${n} ${h < 12 ? "صباحًا" : h < 16 ? "ظهرًا" : h < 19 ? "عصرًا" : "مساءً"}`;
}
