/* Jordan time (Asia/Amman) for every day and period the reports and the home page count by (owner, 19 Dec 2026): a day
   is a Jordan calendar day wherever the merchant's browser is, so "today", "this month" and "1–15 December" are the
   same for him in Amman, on a trip abroad, in his files and on the server.

   Built from the time zone itself (Intl), never by adding 24 hours, so a clock change cannot move a day: Jordan has kept
   UTC+3 all year since October 2022, but older orders fall on days when its clocks moved (a day that began at 01:00, or
   one with 25 hours), and the zone's rules may change again. No React and no browser APIs beyond Intl, so the server
   and the tests use it too.

   This file is the one place that reads the clock's parts and writes a date, a time or "how long ago": every page, email
   and file calls dateText, agoText or agoLong. sharedRules.test.ts refuses Intl dates and the browser's own clock parts
   anywhere else. */

import { spanText } from "./arCount";

type Lang = "ar" | "en";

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
  let off = 3 * HOUR; /* a browser without the time zone's list: Jordan's hours since 2022 */
  try {
    const p: Record<string, number> = {};
    for (const x of fmt().formatToParts(at)) if (x.type !== "literal") p[x.type] = Number(x.value);
    off = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - at;
  } catch {
    /* as above */
  }
  if (offsets.size > 50_000) offsets.clear();
  offsets.set(key, off);
  return off;
}

/** The Jordan date and time of a moment: year, month (1–12), day, hour (0–23), minute, weekday (0 Sunday) */
export function jordanParts(t: number): { y: number; m: number; d: number; h: number; min: number; wd: number } {
  const local = new Date(t + offsetAt(t));
  return { y: local.getUTCFullYear(), m: local.getUTCMonth() + 1, d: local.getUTCDate(), h: local.getUTCHours(), min: local.getUTCMinutes(), wd: local.getUTCDay() };
}

/** The Jordan date and time of a moment as one number (ms, as if it were UTC): two of them are compared to know how far
    off a phone's Jordan time is, whether its clock or its time zone rules are wrong */
export const jordanWall = (t: number = Date.now()): number => t + offsetAt(t);

/** The hour it is in Jordan (0-23): same day delivery stops at its cut-off hour there, wherever the server or the
    customer's phone is */
export const jordanHour = (t: number = Date.now()): number => jordanParts(t).h;

/** The time of day in Jordan (HH:MM). A discount's start and end hours are compared with this. */
export function storeTime(now = new Date()): string {
  const p = jordanParts(now.getTime());
  return `${two(p.h)}:${two(p.min)}`;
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

/** Today's date in Jordan (YYYY-MM-DD), or a given moment's. Coupon dates are compared with this, on the server too. */
export const storeToday = (now = new Date()): string => jordanDayKey(now.getTime());

const two = (n: number) => String(n).padStart(2, "0");
const isoOf = (y: number, m: number, d: number) => `${String(y).padStart(4, "0")}-${two(m)}-${two(d)}`;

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

/* ---------- a date in words ---------- */

/** The app's language for dates: the Gregorian calendar and Latin digits in both, Arabic with «يناير … ديسمبر» */
const dateLocale = (lang: Lang) => (lang === "ar" ? "ar-EG-u-ca-gregory-nu-latn" : "en-GB-u-ca-gregory");

/* Every way the app writes a date. The words beside each: 4 December 2026, 14:05 */
const STYLES = {
  /** "4 December 2026" */
  day: { day: "numeric", month: "long", year: "numeric" },
  /** "4 Dec 2026" */
  dayShort: { day: "numeric", month: "short", year: "numeric" },
  /** "4 December" */
  dayMonth: { day: "numeric", month: "long" },
  /** "4 Dec" */
  dayMonthShort: { day: "numeric", month: "short" },
  /** "Friday, 4 December 2026" */
  weekdayDay: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  /** "Friday 4 December" */
  weekdayDayMonth: { weekday: "long", day: "numeric", month: "long" },
  /** "Friday" */
  weekday: { weekday: "long" },
  /** "December 2026" */
  month: { month: "long", year: "numeric" },
  /** "Dec 2026" */
  monthShort: { month: "short", year: "numeric" },
  /** "December" */
  monthName: { month: "long" },
  /** "Dec" */
  monthNameShort: { month: "short" },
  /** "14:05" / «2:05 م» */
  time: { hour: "numeric", minute: "2-digit" },
  /** "14:05" / «02:05 م» */
  time2: { hour: "2-digit", minute: "2-digit" },
  /** "14:05" in both languages */
  time24: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  /** "14:05:09" / «2:05:09 م»: a report's "updated at" */
  timeSeconds: { hour: "numeric", minute: "2-digit", second: "2-digit" },
  /** "4 December 2026 at 14:05": an invoice */
  dayTime: { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" },
  /** "4 December at 14:05" */
  dayMonthTime: { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" },
  /** "4 Dec, 14:05" */
  dayMonthShortTime: { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" },
  /** "Friday 4 December at 14:05" */
  weekdayDayMonthTime: { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" },
  /** "4 Dec 2026, 14:05" / «4 ديسمبر 2026، 02:05 م» */
  dayShortTime: { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" },
  /** "4 Dec 2026, 14:05" in both languages */
  stamp: { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  /** "04/12/2026, 14:05:09": when a file was made */
  stampSeconds: { day: "numeric", month: "numeric", year: "numeric", hour: "numeric", minute: "numeric", second: "numeric" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
export type DateStyle = keyof typeof STYLES;

/* one formatter per language, way of writing and zone, made once (a report file has tens of thousands of dates) */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(lang: Lang, style: DateStyle, dayOnly: boolean): Intl.DateTimeFormat {
  const key = `${lang}:${style}:${dayOnly}`;
  let f = formatters.get(key);
  if (!f) formatters.set(key, (f = new Intl.DateTimeFormat(dateLocale(lang), { ...STYLES[style], timeZone: dayOnly ? "UTC" : JORDAN_TZ })));
  return f;
}

const DAY_ONLY = /^\d{4}-\d{2}(-\d{2})?$/;
/** A date as every reader sees it, wherever his browser or the server is: a day or a month on its own ("2027-01-31",
    "2027-01") is written as that very day, a moment as its day and hour in Jordan. What is no date comes back as it is
    ("" for a number). The one way anything in the app writes a date. */
export function dateText(v: string | number | Date, lang: Lang, style: DateStyle): string {
  const at = new Date(v);
  if (Number.isNaN(at.getTime())) return typeof v === "string" ? v : "";
  const said = formatter(lang, style, typeof v === "string" && DAY_ONLY.test(v)).format(at);
  return lang === "en" ? said.replace(/\bSept\b/, "Sep") : said; /* three letters like every other short month, as the date picker and the charts have it */
}

/** The day as the month-first places write it (the date picker, a report's or the Wallet's picked days): "Dec 4, 2026",
    «4 ديسمبر 2026»; two days: "Dec 1 - 5, 2026", «1 - 5 ديسمبر 2026». Days as YYYY-MM-DD.
    (The rest of the app says "4 Dec 2026" in English: one order for both is the owner's choice.) */
export function dayRangeText(from: string, to: string, lang: Lang): string {
  const at = (day: string) => ({ d: Number(day.slice(8)), y: day.slice(0, 4), m: dateText(day, lang, lang === "ar" ? "monthName" : "monthNameShort") });
  const [a, b] = [at(from), at(to)];
  const day = (x: typeof a, year: boolean) => (lang === "ar" ? `${x.d} ${x.m}${year ? ` ${x.y}` : ""}` : `${x.m} ${x.d}${year ? `, ${x.y}` : ""}`);
  if (from === to) return day(a, true);
  if (from.slice(0, 7) === to.slice(0, 7)) return lang === "ar" ? `${a.d} - ${b.d} ${b.m} ${b.y}` : `${a.m} ${a.d} - ${b.d}, ${b.y}`;
  return `${day(a, a.y !== b.y)} - ${day(b, true)}`;
}

/** The month's name alone (1 to 12): "December" / «ديسمبر»; `short`: "Dec" (Arabic has no shorter one) */
export const monthName = (m: number, lang: Lang, short = false): string => dateText(`2026-${two(m)}`, lang, short ? "monthNameShort" : "monthName");

/** A weekday's name (0 Sunday): "Sunday" / «الأحد»; `short`: "Sun" / «أحد» */
export function weekdayName(wd: number, lang: Lang, short = false): string {
  const name = dateText(`2026-02-0${wd + 1}`, lang, "weekday"); /* a February that starts on a Sunday */
  return !short ? name : lang === "ar" ? name.replace(/^ال/, "") : name.slice(0, 3);
}

/* ---------- how long ago ---------- */

/** How long ago, in short words: «قبل دقيقة», «قبل 6 د», «قبل ساعة», «قبل ساعتين», «أمس», "6 min ago", "2 h ago". The days
    go by the calendar in Jordan: 26 hours can be two days ago, and "Yesterday" is only yesterday. */
export function agoText(t: number, lang: Lang, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  const ar = lang === "ar";
  if (m < 1) return ar ? "الآن" : "Just now";
  if (m < 60) return ar ? (m === 1 ? "قبل دقيقة" : `قبل ${m} د`) : `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return ar ? `قبل ${spanText(h, "hour", lang)}` : `${h} h ago`;
  return daysAgoText(t, lang, now);
}
function daysAgoText(t: number, lang: Lang, now: number): string {
  const d = Math.max(1, jordanDaysAgo(t, now));
  if (d === 1) return lang === "ar" ? "أمس" : "Yesterday";
  return lang === "ar" ? `قبل ${spanText(d, "day", lang)}` : `${d} days ago`;
}
/** The same from an hour up, with the hours in full: "1 hour ago", "5 hours ago" */
export function hoursAgoText(t: number, lang: Lang, now = Date.now()): string {
  const h = Math.max(1, Math.floor((now - t) / HOUR));
  if (h >= 24) return daysAgoText(t, lang, now);
  return lang === "ar" ? `قبل ${spanText(h, "hour", lang)}` : `${spanText(h, "hour", lang)} ago`;
}

const relative = new Map<Lang, Intl.RelativeTimeFormat>();
/** `n` of a unit ago in full words, as the bell and Diwan say it: "3 minutes ago", "yesterday", «قبل 3 دقائق» */
export function agoOf(n: number, unit: "minute" | "hour" | "day" | "week" | "month" | "year", lang: Lang): string {
  let f = relative.get(lang);
  if (!f) relative.set(lang, (f = new Intl.RelativeTimeFormat(dateLocale(lang), { numeric: "auto" })));
  return f.format(-n, unit);
}
/** How long ago in full words, never less than a minute; its days go by the calendar in Jordan */
export function agoLong(t: number, lang: Lang, now = Date.now()): string {
  const m = Math.max(1, Math.floor((now - t) / 60_000));
  if (m < 60) return agoOf(m, "minute", lang);
  if (m < 24 * 60) return agoOf(Math.floor(m / 60), "hour", lang);
  return agoOf(Math.max(1, jordanDaysAgo(t, now)), "day", lang);
}

/** A moment as the value of a date-and-time box (datetime-local), in Jordan time wherever the browser is; "" for none */
export function toJordanBox(v: string | number | Date | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  const t = new Date(v).getTime();
  if (Number.isNaN(t)) return "";
  const p = jordanParts(t);
  return `${isoOf(p.y, p.m, p.d)}T${two(p.h)}:${two(p.min)}`;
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
