/* The reports a merchant makes on the Reports page («إنشاء تقرير», components/Reports.tsx): kept in his store data
   ("seen-reports", sent to the server with the rest of his store, so they are on his other devices too, while Diwan has
   report files on: app/api/store), and turned into a file each time he downloads one: a real CSV (UTF-8 with a BOM, so
   Excel opens the Arabic right) or a clean report page opened in the print window, where "Save as PDF" makes the PDF.

   What is in a file, column by column, comes from one place (components/reportColumns.ts): the columns he ticked for the
   report, each worked out by its one function, the same for the CSV and the PDF. The figures are his store's own: his
   orders and products, his visits as the server counts them (server/storeVisits.ts), his abandoned carts
   (server/storeCarts.ts) and his Bastah commission statement (server/commissionStatement.ts). A file is named after the
   report and the day it was made ("<name> 2026-12-13.csv"). */

import { cleanLine } from "./safe";
import { dateLocale } from "./content";
import { merchantCall } from "./merchantApi";
import type { Product } from "./records";
import { storeToday } from "./records";
import { reportsCopy } from "./reportsContent";
import { cleanPeriod, periodSpans, RANGE_PERIODS, type Period } from "./storeNumbers";
import { jordanDayKey, JORDAN_TZ } from "./jordanTime";
import { cutNote } from "./orderCut";
import { cleanStatement, type CommissionStatement } from "./commissionStatement";
import { buildFile, formatFile, pickedColumns, REPORT_TYPES, STOCK_AT_END_COLUMNS, tourStatement, type FrozenFile, type ReportCart, type ReportOrder } from "./reportColumns";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { browserSource, tourCarts } from "./tourClosedMonths";
import { cleanFrozen, monthsStatus, periodFile, type MonthState } from "./closedMonths";
import type { VisitStats } from "./visitStats";

export { REPORT_TYPES };
export const REPORTS_KEY = "seen-reports";
/* the newest 50 are kept */
const KEEP = 50;
/* the periods (reportsContent files.ranges), by the number a saved report keeps: 2 this month, 3 any month, 4 any
   quarter, 5 any year. 0 and 1 (the last 7 and 30 days) and 6 (a custom range) are no longer offered (closed months,
   owner 20 Dec 2026: files cover whole months only, a closed month as it was saved): a report saved with one reads as
   "this month" (accounts are reset at launch, so nothing more is moved). */
export const REPORT_RANGES = 7;
/** The periods a new report can have, in the picker's order */
export const OFFERED_RANGES: readonly number[] = [2, 3, 4, 5];
/** The first of the periods that keep their month, quarter or year in `period` */
export const PICKED_RANGE = 3;
/* a period no longer offered: "this month" */
const THIS_MONTH_RANGE = 2;
/* the most columns a report keeps (every type has fewer) */
const COLUMNS_MAX = 40;

/** A report he made: its name, what it reports (0 Sales, 1 Orders, 2 Customers, 3 Visitors, 4 Abandoned carts,
    5 Payments, 6 Inventory, 7 Order lines, 8 Bastah commission statement: components/reportColumns.ts FILES), the period
    (2 this month; 3 any month, 4 any quarter, 5 any year, kept with its `period`), the file (0 CSV, 1 PDF) and the columns he ticked (their ids; left out on a report saved before
    the picker, which keeps the columns its file had then). id: when it was made (ms), which also names it in the list.
    Every day is a Jordan day. */
export type SavedReport = { id: number; name: string; section: number; range: number; format: number; period?: Period; columns?: string[] };

/** The period a report covers: a fixed one (worked out again from the day the file is made), else the one kept */
export const reportPeriod = (r: Pick<SavedReport, "range" | "period">): Period => (r.range < PICKED_RANGE ? RANGE_PERIODS[r.range] : r.period ?? RANGE_PERIODS[1]);
/** The kinds of period the picked ranges keep, in their order (3–5) */
const PICKED_KINDS: readonly Period["kind"][] = ["month", "quarter", "year"];

const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < max ? v : null);

/** A report's saved columns, cleaned: the ids, each a short word, at most COLUMNS_MAX; undefined when none were saved */
function savedColumns(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const ids = v.filter((x): x is string => typeof x === "string" && /^[A-Za-z][A-Za-z0-9]{0,30}$/.test(x)).slice(0, COLUMNS_MAX);
  return ids.length ? Array.from(new Set(ids)) : undefined;
}

/** The saved reports, newest first. Anything broken in storage is left out (an older version saved the same shape). */
export function readReports(): SavedReport[] {
  try {
    const raw = JSON.parse(localStorage.getItem(REPORTS_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: SavedReport[] = [];
    for (const x of raw) {
      if (!x || typeof x !== "object") continue;
      const r = x as Record<string, unknown>;
      const name = cleanLine(r.name, 60);
      const section = whole(r.section, REPORT_TYPES);
      const kept = whole(r.range, REPORT_RANGES);
      /* the last 7 or 30 days or a custom range (no longer offered): this month */
      const range = kept !== null && !OFFERED_RANGES.includes(kept) ? THIS_MONTH_RANGE : kept;
      const format = whole(r.format, 2) ?? 0;
      if (typeof r.id !== "number" || !Number.isSafeInteger(r.id) || name.length < 2 || section === null || range === null) continue;
      /* a picked period keeps its month, quarter, year or days, of the kind its range names */
      const period = range >= PICKED_RANGE ? cleanPeriod(r.period) : null;
      if (range >= PICKED_RANGE && period?.kind !== PICKED_KINDS[range - PICKED_RANGE]) continue;
      const columns = savedColumns(r.columns);
      out.push({ id: r.id, name, section, range, format, ...(period ? { period } : {}), ...(columns ? { columns } : {}) });
    }
    return out;
  } catch {
    return [];
  }
}

/** Keeps the list (newest first, at most 50). False when this browser's storage refused it. */
export function writeReports(list: SavedReport[]): boolean {
  try {
    localStorage.setItem(REPORTS_KEY, JSON.stringify(list.slice(0, KEEP)));
    return true;
  } catch {
    return false;
  }
}

/** "<report name> <YYYY-MM-DD>.<ext>" (owner, 10 Dec: clear download names, the report's name and the date), without
    characters a file name can't have */
export function reportFileName(name: string, ext: "csv" | "pdf", lang: "ar" | "en", now = new Date()): string {
  const base = name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || reportsCopy[lang].files.fileWords.fallbackName;
  /* the Jordan date */
  const d = jordanDayKey(now.getTime());
  return `${base} ${d}.${ext}`;
}

/** What a report's file is made from */
export type ReportInputs = {
  lang: "ar" | "en";
  orders: ReportOrder[];
  products: Product[];
  /* the server's visit numbers, null when visits are not counted for this store (not signed in, the tour) */
  visits: VisitStats | null;
  /* a signed-in store: its abandoned carts and its commission statement are on the server */
  signedIn: boolean;
  /* the platform tour: its commission statement is made from its made-up orders */
  tour?: boolean;
  /* Bastah's commission rate for this store, when the page already knows it (else read from the Wallet when signed in) */
  rateBp?: number;
  storeName: string;
  now: Date;
  /* not every store order could be read (components/useStoreOrders.ts cutBefore): the orders placed before this moment
     are not read, and every file made from the orders says so, whatever its period (R26, R32: components/orderCut.ts) */
  cutBefore?: number | null;
};

/** A report's file: the lines above it (its name, the store, the type, the period, when it was made), its rows (the
    first being the column names), and for the commission statement the balance lines above and below the table and the
    payments table after it */
export type Table = { meta: [string, string][]; rows: string[][]; top?: [string, string][]; bottom?: [string, string][]; more?: { title: string; rows: string[][] }[] };

/** A report's table, with the columns he ticked. Abandoned carts and the commission statement are read from the server,
    so it waits; null when they (or the visits) could not be read now. */
export async function reportTable(r: SavedReport, input: ReportInputs): Promise<Table | null> {
  const w = reportsCopy[input.lang].files;
  const f = w.fileWords;
  const period = reportPeriod(r);
  const { span } = periodSpans(period, input.now);
  /* the period's first and last Jordan day, as the server's statement takes them */
  const from = jordanDayKey(span.from);
  const to = jordanDayKey(span.to - 1);
  /* a moment as the file writes it, in Jordan time */
  const when = (t: number) => new Date(t).toLocaleString(dateLocale(input.lang), { timeZone: JORDAN_TZ });
  /* the period names the real days it covers (a fixed one is worked out again each time the file is made, so its days
     are the ones before this file was made, not before the report was saved), and the file says both when the report
     was saved and when this file was made (R19) */
  const meta: [string, string][] = [
    [f.report, r.name],
    [f.store, input.storeName],
    [f.type, w.types[r.section]],
    [f.period, reportsCopy[input.lang].periodDays(period, from, jordanDayKey(Math.max(span.from, span.to - 1)))],
    [f.saved, when(r.id)],
    [f.made, when(input.now.getTime())],
  ];
  /* never a silent cut (R26, R32): when not every store order could be read, every file made from the orders says so,
     whatever its period (an unread older order can be sold, refunded or owe commission in any later one), Visitors too
     (its Orders and Conversion count them); not abandoned carts or the commission statement, read whole from the server */
  const cut = r.section !== 8 && r.section !== 4 ? cutNote(input.cutBefore, input.lang) : null;
  if (cut) meta.push([cut.label, cut.text]);
  const words = reportsCopy[input.lang];
  /* a month, quarter or year (closed months, owner 20 Dec 2026): each month that ended as it was saved when it closed,
     never worked out again, and the open one live, added up (components/closedMonths.ts periodFile); the server's for
     a signed-in store, this browser's for the tour (and a store kept only here) */
  if (r.range >= PICKED_RANGE) {
    const got = input.signedIn && !input.tour ? await serverFile(period, r.section, input.lang) : await periodFile(period, r.section, input.lang, input.now.getTime(), browserSource({ orders: input.orders, products: input.products, visits: input.visits, now: input.now.getTime(), tour: input.tour }));
    if (!got) return null;
    const day = (t: number) => new Date(t).toLocaleDateString(dateLocale(input.lang), { timeZone: JORDAN_TZ, day: "numeric", month: "long", year: "numeric" });
    const state = monthsStatus(got.months, input.now.getTime(), words, day);
    if (state) meta.push([words.monthsLabel, state]);
    /* not every store order could be read for the months worked out now: the note, once */
    const late = r.section !== 8 && r.section !== 4 && !cut ? cutNote(got.cutBefore, input.lang) : null;
    if (late) meta.push([late.label, late.text]);
    const built = formatFile(got.file, pickedColumns(r.section, r.columns));
    return { meta, rows: built.rows, ...(built.top.length ? { top: built.top } : {}), ...(built.bottom.length ? { bottom: built.bottom } : {}), ...(built.more.length ? { more: built.more } : {}) };
  }
  meta.push([words.monthsLabel, words.openMonth]);
  /* a signed-in store whose visits could not be read now: no Visitors file (it would say visits aren't kept for it) */
  if (r.section === 3 && input.signedIn && !input.tour && !input.visits) return null;
  let carts: ReportCart[] | null = null;
  let statement: CommissionStatement | null = null;
  let rateBp = input.rateBp ?? SETTING_DEFAULTS.commission.rateBp;
  /* the tour first: its made-up store has its own carts and statement (the tour counts as signed in for its visits, but
     the server knows nothing of its store) */
  if (r.section === 4 && input.tour) carts = tourCarts(span);
  else if (r.section === 4 && input.signedIn) {
    const got = await allCarts(r.range);
    if (!got) return null;
    carts = got.carts;
    /* the safety cap was hit: a line above the table says so, never a silent cut (R6) */
    if (got.cut) meta.push(input.lang === "ar" ? ["ملاحظة", `يعرض هذا الملف أحدث ${carts.length.toLocaleString("en-US")} سلة متروكة فقط`] : ["Note", `This file shows only the newest ${carts.length.toLocaleString("en-US")} abandoned carts`]);
  }
  if (r.section === 8) {
    if (input.tour) {
      const c = SETTING_DEFAULTS.commission;
      statement = tourStatement(input.orders, c.rateBp, c.payHours, from, to, input.now.getTime());
    } else if (input.signedIn) {
      const res = await merchantCall(`/api/wallet/statement?from=${from}&to=${to}`, "GET");
      statement = res?.status === 200 && res.data?.result === "ok" ? cleanStatement(res.data.statement) : null;
      if (!statement) return null;
    }
  }
  /* the stock at the end of the period, when the Inventory file has a column that reads it (In stock, Status, Stock
     value, Stock at period end: reportColumns.ts STOCK_AT_END_COLUMNS, R35; the tour: as it is now) */
  const columns = pickedColumns(r.section, r.columns);
  let stockAtEnd: Record<number, number | null> | undefined;
  if (r.section === 6 && columns.some((c) => STOCK_AT_END_COLUMNS.includes(c)) && input.signedIn && !input.tour) {
    const res = await merchantCall(`/api/stock-history?at=${span.to}`, "GET");
    const v = res?.status === 200 && res.data?.result === "ok" ? res.data.stock : null;
    if (!v || typeof v !== "object") return null;
    stockAtEnd = {};
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (Number.isSafeInteger(Number(k)) && (n === null || (typeof n === "number" && Number.isFinite(n)))) stockAtEnd[Number(k)] = n as number | null;
  }
  /* the store's own rate, for the commission of orders that kept none (as the Reports page reads it: ReportSections.tsx) */
  if ((r.section === 0 || r.section === 7) && input.signedIn && !input.tour && input.rateBp === undefined) {
    const day = storeToday(input.now);
    const res = await merchantCall(`/api/wallet?from=${day}&to=${day}`, "GET");
    const v = res?.status === 200 ? Number(res.data?.wallet?.settings?.rateBp) : NaN;
    /* not read: no file, rather than one with Bastah's starting rate in place of the store's own */
    if (!(Number.isFinite(v) && v >= 0)) return null;
    rateBp = v;
  }
  const built = buildFile(r.section, columns, period, {
    lang: input.lang,
    orders: input.orders,
    products: input.products,
    visits: input.visits,
    carts,
    ...(stockAtEnd ? { stockAtEnd } : {}),
    statement,
    rateBp,
    now: input.now,
  });
  return { meta, rows: built.rows, ...(built.top.length ? { top: built.top } : {}), ...(built.bottom.length ? { bottom: built.bottom } : {}), ...(built.more.length ? { more: built.more } : {}) };
}

/* a month, quarter or year's file from the server (app/api/closed-months), with every column; null when it could not
   be read */
async function serverFile(period: Period, section: number, lang: "ar" | "en"): Promise<{ file: FrozenFile; months: MonthState[]; cutBefore: number | null } | null> {
  const res = await merchantCall(`/api/closed-months?period=${encodeURIComponent(JSON.stringify(period))}&part=file&section=${section}&lang=${lang}`, "GET");
  const file = res?.status === 200 && res.data?.result === "ok" ? cleanFrozen(res.data.file) : null;
  const months = Array.isArray(res?.data?.months) ? (res.data.months as MonthState[]).filter((m) => m && typeof m.month === "string" && (m.closedAt === null || typeof m.closedAt === "number")) : [];
  const cutBefore = typeof res?.data?.cutBefore === "number" && Number.isFinite(res.data.cutBefore) ? (res.data.cutBefore as number) : null;
  return file && months.length ? { file, months, cutBefore } : null;
}

/** The most pages of abandoned carts one file reads (the server gives them 100 at a time, newest first: 50,000 carts) */
export const CART_PAGES_MAX = 500;

/* every abandoned cart of the period, page after page until the server has no next page (the server gives them 100 at a
   time, server/storeCarts.ts LIST_PAGE); null when a page fails. `cut`: CART_PAGES_MAX pages were read and the server
   still had more, so the file holds only the newest carts and says so. Only what the file shows is kept: never the
   cart's contact (its masked phone or email) or city */
async function allCarts(range: number): Promise<{ carts: ReportCart[]; cut: boolean } | null> {
  const out: ReportCart[] = [];
  const time = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
  let next: string | null = null;
  for (let i = 0; i < CART_PAGES_MAX; i++) {
    const res = await merchantCall(`/api/abandoned-carts?range=${range}${next ? `&before=${encodeURIComponent(next)}` : ""}`, "GET");
    if (res?.status !== 200 || res.data?.result !== "ok" || !Array.isArray(res.data.carts)) return null;
    for (const c of res.data.carts as Record<string, unknown>[])
      out.push({
        name: typeof c.name === "string" ? c.name : "",
        lines: (Array.isArray(c.lines) ? (c.lines as Record<string, unknown>[]) : []).map((l) => ({
          name: typeof l?.name === "string" ? l.name : "",
          qty: Number(l?.qty) || 0,
          ...(typeof l?.size === "string" && l.size ? { size: l.size } : {}),
        })),
        total: Number(c.total) || 0,
        updatedAt: time(c.updatedAt) ?? 0,
        reminders: Number(c.reminders) || 0,
        remindedAt: time(c.remindedAt),
        recovered: c.recovered === true,
        order: typeof c.order === "number" ? c.order : null,
        recoveredAt: time(c.recoveredAt),
      });
    next = typeof res.data.next === "string" && res.data.next ? res.data.next : null;
    if (!next) break;
  }
  return { carts: out, cut: next !== null };
}

/* ---------------- the files ---------------- */

/* a cell as CSV: in quotes when it has a comma, a quote or a new line; a cell that starts like a formula (= + - @, tab,
   return) and is not a number gets a ' first, so Excel shows it instead of running it (names are typed by visitors) */
function csvCell(v: string): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The report as CSV text: its lines, an empty line, then the table (the commission statement: its opening balance
    above the table, its balance lines under it and the payments table after an empty line) */
export function reportCsv(t: Table): string {
  const lines: string[][] = [...t.meta, []];
  if (t.top?.length) lines.push(...t.top, []);
  lines.push(...t.rows);
  if (t.bottom?.length) lines.push([], ...t.bottom);
  for (const m of t.more ?? []) lines.push([], [m.title], ...m.rows);
  return lines.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Downloads the CSV file (with the BOM Excel needs to read UTF-8) */
export function downloadCsv(t: Table, fileName: string) {
  const blob = new Blob(["\uFEFF" + reportCsv(t)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/* An @font-face rule's url(...)s written out in full. The site's stylesheet names its font files from where the
   stylesheet sits ("../media/…" from /_next/static/css/), but the print page isn't there, so the same words would point
   nowhere and the PDF fell back to a plain face (18 Dec 2026). `base` is the stylesheet's own address. */
export function absoluteFontUrls(cssText: string, base: string): string {
  return cssText.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (whole, _q: string, src: string) => {
    if (/^(data|blob):/i.test(src)) return whole;
    try {
      return `url("${new URL(src, base).href}")`;
    } catch {
      return whole;
    }
  });
}

/* the page's own font (Readex Pro, kept by the site), so the printed report looks like Bastah: its @font-face rules,
   with their file addresses made whole */
function pageFonts(): { faces: string; family: string } {
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const names = family.split(",").map((x) => x.trim().replace(/^["']|["']$/g, ""));
  const faces: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules ?? [])) {
      if (rule instanceof CSSFontFaceRule && names.includes(rule.style.getPropertyValue("font-family").trim().replace(/^["']|["']$/g, "")))
        faces.push(absoluteFontUrls(rule.cssText, sheet.href ?? document.baseURI));
    }
  }
  return { faces: faces.join("\n"), family };
}

/* a table of the print page: its head row and its rows */
const table = (head: string[], body: string[][]) =>
  `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
/* lines of "name: amount" above or under the table (the commission statement's balances); the last one under it, the
   closing balance, over a line */
const lines = (l: [string, string][] | undefined, closing = false) =>
  l?.length ? `<div class="b">${l.map(([k, v], i) => { const c = closing && i === l.length - 1 ? ' class="l"' : ""; return `<span${c}>${esc(k)}</span><b${c}>${esc(v)}</b>`; }).join("")}</div>` : "";

/** The report as its own page (A4, the store's name and the report's details above the table), for the print window */
export function reportPage(t: Table, section: string, lang: "ar" | "en"): string {
  const f = reportsCopy[lang].files.fileWords;
  const { faces, family } = pageFonts();
  const [head, ...body] = t.rows;
  const name = t.meta[0][1];
  const store = t.meta[1][1];
  /* many columns (he can tick up to every one): the page turns sideways and the table's type gets smaller */
  const wide = head.length > 7;
  /* the print page is its own document, so it can't read app/globals.css: the purple palette is written out as hex
     (Dark text, Lavender wash + Purple text eyebrow, Muted text, Silver head row over a Lavender line, Line dividers,
     Neutral stripes). print-color-adjust: exact keeps those colours when the print window's "Background graphics" is off,
     as it is by default in Chrome. */
  return `<!DOCTYPE html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${faces}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4${wide ? " landscape" : ""};margin:${wide ? 10 : 16}mm}body{font-family:${family};color:#1F0433;margin:0}h1{font-size:24px;margin:6px 0 4px}
.eb{display:inline-block;background:#F3ECFF;color:#6D33D6;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600}
.m{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;margin:14px 0 20px;font-size:12.5px;color:#6A5C78}.m b{color:#1F0433}
table{width:100%;border-collapse:collapse;font-size:${wide ? 10 : 12.5}px}th{text-align:start;font-weight:600;background:#E8E4EB;padding:9px 10px;border-bottom:2px solid #AE72FF}
td{padding:8px 10px;border-bottom:1px solid #D9D2DF}tr:nth-child(even) td{background:#F5F4F6}.f{margin-top:18px;font-size:11px;color:#6A5C78}${wide ? "th,td{padding:6px 5px}" : ""}
.b{display:grid;grid-template-columns:1fr auto;gap:4px 24px;margin:12px 0;font-size:12.5px}.b span{color:#6A5C78}.b b{text-align:end}.b .l{border-top:2px solid #AE72FF;padding-top:6px}
h2{font-size:15px;margin:22px 0 8px}
</style></head><body><span class="eb">${esc(section)}</span><h1>${esc(name)}</h1><div class="m">${t.meta
    .slice(1)
    .map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`)
    .join("")}</div>${lines(t.top)}${table(head, body)}${lines(t.bottom, true)}${(t.more ?? [])
    .map((m) => `<h2>${esc(m.title)}</h2>${table(m.rows[0] ?? [], m.rows.slice(1))}`)
    .join("")}<p class="f">${esc(f.brand)} · ${esc(store)}</p></body></html>`;
}

/** Opens the print window on the report's page (a hidden frame of this page; "Save as PDF" there makes the file).
    The frame goes a minute later. */
export function printReport(t: Table, section: string, lang: "ar" | "en") {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("data-report-print", "");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;inset-inline-end:0;bottom:0";
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) return frame.remove();
  doc.open();
  doc.write(reportPage(t, section, lang));
  doc.close();
  const go = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      /* a browser that can't print from a frame: nothing more to do */
    }
    window.setTimeout(() => frame.remove(), 60_000);
  };
  /* the font first, so the page isn't printed in a fallback face: every face is asked for (a face only starts loading
     when something on the page needs it, so "ready" alone could come too early), at most 4 seconds, then print */
  const fonts = doc.fonts;
  const loaded = fonts
    ? Promise.all(Array.from(fonts as unknown as Iterable<FontFace>).map((face) => face.load().catch(() => undefined))).then(() => fonts.ready)
    : Promise.resolve();
  let printed = false;
  const once = () => {
    if (printed) return;
    printed = true;
    window.setTimeout(go, 150);
  };
  loaded.then(once, once);
  window.setTimeout(once, 4000);
}
