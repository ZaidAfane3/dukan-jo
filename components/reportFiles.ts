/* The reports a merchant makes on the Reports page («إنشاء تقرير», components/Reports.tsx): kept in his store data
   ("seen-reports", sent to the server with the rest of his store, so they are on his other devices too, while Diwan has
   report files on: app/api/store), and turned into a file each time he downloads one: a real CSV (UTF-8 with a BOM, so
   Excel opens the Arabic right) or a clean report page opened in the print window, where "Save as PDF" makes the PDF.

   The figures are his store's own, worked out the same way as on the page (storeNumbers.ts): his orders and products,
   his visits as the server counts them (server/storeVisits.ts) and his abandoned carts (server/storeCarts.ts). A file is
   named after the report and the day it was made ("<name> 2026-12-13.csv"). */

import { cleanLine } from "./safe";
import { dateLocale } from "./content";
import { merchantMoney } from "./moneyText";
import { merchantCall } from "./merchantApi";
import type { Product } from "./records";
import { reportsCopy } from "./reportsContent";
import { cleanPeriod, customerKey, isSale, isTestOrder, ordersReport, paymentsReport, periodSpans, RANGE_PERIODS, salesFigures, type CountedOrder, type Period } from "./storeNumbers";
import { jordanDayKey, jordanDays, JORDAN_TZ } from "./jordanTime";
import type { VisitStats } from "./visitStats";

export const REPORTS_KEY = "seen-reports";
/* the newest 50 are kept */
const KEEP = 50;
export const REPORT_TYPES = 7;
/* the periods (reportsContent files.ranges): 0–2 the fixed ones, 3–6 any month, quarter, year and a custom range */
export const REPORT_RANGES = 7;
/** The first of the periods that keep their month, quarter, year or days in `period` */
export const PICKED_RANGE = 3;

/** A report he made: its name, what it reports (Sales, Orders, Customers, Visitors, Abandoned carts, Payments,
    Inventory), the period (0 the last 7 days, 1 the last 30 days, 2 this month; 3 any month, 4 any quarter, 5 any year,
    6 a custom range, kept with its `period`) and the file (0 CSV, 1 PDF). id: when it was made (ms), which also names it
    in the list. Every day is a Jordan day. */
export type SavedReport = { id: number; name: string; section: number; range: number; format: number; period?: Period };

/** The period a report covers: a fixed one (worked out again from the day the file is made), else the one kept */
export const reportPeriod = (r: Pick<SavedReport, "range" | "period">): Period => (r.range < PICKED_RANGE ? RANGE_PERIODS[r.range] : r.period ?? RANGE_PERIODS[1]);
/** The kinds of period the picked ranges keep, in their order (3–6) */
const PICKED_KINDS: readonly Period["kind"][] = ["month", "quarter", "year", "custom"];

const whole = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < max ? v : null);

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
      const range = whole(r.range, REPORT_RANGES);
      const format = whole(r.format, 2) ?? 0;
      if (typeof r.id !== "number" || !Number.isSafeInteger(r.id) || name.length < 2 || section === null || range === null) continue;
      /* a picked period keeps its month, quarter, year or days, of the kind its range names */
      const period = range >= PICKED_RANGE ? cleanPeriod(r.period) : null;
      if (range >= PICKED_RANGE && period?.kind !== PICKED_KINDS[range - PICKED_RANGE]) continue;
      out.push({ id: r.id, name, section, range, format, ...(period ? { period } : {}) });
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
  orders: CountedOrder[];
  products: Product[];
  /* the server's visit numbers, null when visits are not counted for this store (not signed in, the tour) */
  visits: VisitStats | null;
  /* a signed-in store: its abandoned carts are on the server */
  signedIn: boolean;
  storeName: string;
  now: Date;
};

type Table = { meta: [string, string][]; rows: string[][] };

const money = (n: number) => merchantMoney(n).replace(/,/g, "");

/* each Jordan day of a span, as its own span (a year at most: 366 days) */
const daysOf = (span: { from: number; to: number }) => jordanDays(span, 366);

/** A report's table: the lines above it (its name, the store, the type, the period, when it was made) and its rows,
    the first being the column names. Abandoned carts are read from the server, so it waits; null when they (or the
    visits) could not be read now. */
export async function reportTable(r: SavedReport, input: ReportInputs): Promise<Table | null> {
  const w = reportsCopy[input.lang].files;
  const f = w.fileWords;
  const cur = reportsCopy[input.lang].currency;
  const period = reportPeriod(r);
  const { span } = periodSpans(period, input.now);
  /* days and times in Jordan time, wherever the browser is */
  const dayText = (t: number) => new Intl.DateTimeFormat(dateLocale(input.lang), { day: "numeric", month: "long", year: "numeric", timeZone: JORDAN_TZ }).format(new Date(t));
  const meta: [string, string][] = [
    [f.report, r.name],
    [f.store, input.storeName],
    [f.type, w.types[r.section]],
    [f.period, r.range < PICKED_RANGE ? w.ranges[r.range] : reportsCopy[input.lang].periodName(period)],
    [f.created, new Date(r.id).toLocaleString(dateLocale(input.lang), { timeZone: JORDAN_TZ })],
  ];
  const withMoney = (s: string) => `${s} (${cur})`;
  let rows: string[][];
  const days = daysOf(span);

  if (r.section === 0) {
    /* the sales split, as on the page (storeNumbers.ts salesFigures): gross − discounts = net; net + delivery = charged */
    rows = [[f.day, withMoney(f.totalSales), withMoney(f.discounts), withMoney(f.netSales), withMoney(f.delivery), withMoney(f.charged)]];
    for (const d of days) {
      const s = salesFigures(input.orders, input.products, d);
      rows.push([dayText(d.from), money(s.gross), money(s.discounts), money(s.net), money(s.delivery), money(s.charged)]);
    }
  } else if (r.section === 1) {
    rows = [[f.day, f.orders, f.cancelled, withMoney(f.average)]];
    for (const d of days) {
      const day = ordersReport(input.orders, d);
      const s = salesFigures(input.orders, input.products, d);
      rows.push([dayText(d.from), String(day.all), String(day.byStatus.cancelled), money(s.average)]);
    }
  } else if (r.section === 2) {
    rows = [[f.customer, f.orders, withMoney(f.spent), f.city]];
    /* the period's customers (cancelled, refunded and card or CliQ test orders are not purchases), most orders first;
       an order with no phone or email belongs to no one */
    const people = new Map<string, { name: string; orders: number; spent: number; city: string; last: number }>();
    for (const o of input.orders) {
      if (!isSale(o) || isTestOrder(o) || !o.created || o.created < span.from || o.created >= span.to) continue;
      const k = customerKey(o);
      if (!k) continue;
      const p = people.get(k) ?? { name: o.customer, orders: 0, spent: 0, city: "", last: 0 };
      if (o.created >= p.last) {
        p.name = o.customer;
        p.last = o.created;
        if (o.city) p.city = o.city;
      }
      if (!p.city && o.city) p.city = o.city;
      p.orders += 1;
      p.spent += o.total;
      people.set(k, p);
    }
    for (const p of Array.from(people.values()).sort((a, b) => b.orders - a.orders || b.spent - a.spent)) rows.push([p.name, String(p.orders), money(p.spent), p.city]);
  } else if (r.section === 3) {
    rows = [[f.day, f.visits, f.views]];
    if (!input.visits) rows.push([f.notTracked, "", ""]);
    else {
      /* the server keeps each day's visits by its Jordan date */
      const key = jordanDayKey;
      const byDay = new Map(input.visits.days.map((d) => [d.day, d]));
      for (const d of days) {
        const v = byDay.get(key(d.from));
        rows.push([dayText(d.from), String(v?.visits ?? 0), String(v?.views ?? 0)]);
      }
    }
  } else if (r.section === 4) {
    rows = [[f.customer, f.products, withMoney(f.total), f.cartStatus]];
    if (!input.signedIn) rows.push([f.notTracked, "", "", ""]);
    /* the server keeps carts for the fixed periods only (server/storeCarts.ts: 7 days, 30 days, this month) */
    else if (r.range >= PICKED_RANGE) rows.push([f.cartsFixedOnly, "", "", ""]);
    else {
      const carts = await allCarts(r.range);
      if (!carts) return null;
      for (const c of carts) rows.push([c.name ? `${c.name} (${c.contact})` : c.contact, String(c.items), money(c.total), c.recovered ? f.recovered : c.reminders > 0 ? f.reminded : f.notReminded]);
    }
  } else if (r.section === 5) {
    rows = [[f.method, f.orders, withMoney(f.amount)]];
    const p = paymentsReport(input.orders, span);
    const names = reportsCopy[input.lang].pays;
    const keys = (["cliq", "cash", "card", "none"] as const).filter((k) => k !== "none" || p.none.count > 0);
    for (const k of [...keys].sort((a, b) => p[b].count - p[a].count)) rows.push([names[k], String(p[k].count), money(p[k].sum)]);
  } else {
    rows = [[f.product, withMoney(f.price), f.inStock, f.status]];
    for (const p of input.products.filter((x) => !x.deletedAt)) {
      const status = p.unlimited ? f.available : p.quantity <= 0 ? f.soldOut : p.quantity <= p.lowAt ? f.low : f.available;
      rows.push([p.name, money(p.sale ?? p.price ?? 0), p.unlimited ? f.unlimited : String(Math.max(0, p.quantity)), status]);
    }
  }
  if (rows.length === 1) rows.push([f.none, ...rows[0].slice(1).map(() => "")]);
  return { meta, rows };
}

type CartRow = { name: string; contact: string; items: number; total: number; reminders: number; recovered: boolean };

/* every abandoned cart of the period, page after page (the server gives them 50 at a time); null when a page fails */
async function allCarts(range: number): Promise<CartRow[] | null> {
  const out: CartRow[] = [];
  let next: string | null = null;
  for (let i = 0; i < 40; i++) {
    const res = await merchantCall(`/api/abandoned-carts?range=${range}${next ? `&before=${encodeURIComponent(next)}` : ""}`, "GET");
    if (res?.status !== 200 || res.data?.result !== "ok" || !Array.isArray(res.data.carts)) return null;
    for (const c of res.data.carts as Record<string, unknown>[])
      out.push({
        name: typeof c.name === "string" ? c.name : "",
        contact: typeof c.contact === "string" ? c.contact : "",
        items: Number(c.items) || 0,
        total: Number(c.total) || 0,
        reminders: Number(c.reminders) || 0,
        recovered: c.recovered === true,
      });
    next = typeof res.data.next === "string" && res.data.next ? res.data.next : null;
    if (!next) break;
  }
  return out;
}

/* ---------------- the files ---------------- */

/* a cell as CSV: in quotes when it has a comma, a quote or a new line; a cell that starts like a formula (= + - @, tab,
   return) and is not a number gets a ' first, so Excel shows it instead of running it (names are typed by visitors) */
function csvCell(v: string): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The report as CSV text: its lines, an empty line, then the table */
export function reportCsv(t: Table): string {
  return [...t.meta, [], ...t.rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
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

/** The report as its own page (A4, the store's name and the report's details above the table), for the print window */
export function reportPage(t: Table, section: string, lang: "ar" | "en"): string {
  const f = reportsCopy[lang].files.fileWords;
  const { faces, family } = pageFonts();
  const [head, ...body] = t.rows;
  const name = t.meta[0][1];
  const store = t.meta[1][1];
  /* the print page is its own document, so it can't read app/globals.css: the purple palette is written out as hex
     (Dark text, Lavender wash + Purple text eyebrow, Muted text, Silver head row over a Lavender line, Line dividers,
     Neutral stripes). print-color-adjust: exact keeps those colours when the print window's "Background graphics" is off,
     as it is by default in Chrome. */
  return `<!DOCTYPE html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(name)}</title><style>${faces}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4;margin:16mm}body{font-family:${family};color:#1F0433;margin:0}h1{font-size:24px;margin:6px 0 4px}
.eb{display:inline-block;background:#F3ECFF;color:#6D33D6;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600}
.m{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;margin:14px 0 20px;font-size:12.5px;color:#6A5C78}.m b{color:#1F0433}
table{width:100%;border-collapse:collapse;font-size:12.5px}th{text-align:start;font-weight:600;background:#E8E4EB;padding:9px 10px;border-bottom:2px solid #AE72FF}
td{padding:8px 10px;border-bottom:1px solid #D9D2DF}tr:nth-child(even) td{background:#F5F4F6}.f{margin-top:18px;font-size:11px;color:#6A5C78}
</style></head><body><span class="eb">${esc(section)}</span><h1>${esc(name)}</h1><div class="m">${t.meta
    .slice(1)
    .map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`)
    .join("")}</div><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body
    .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table><p class="f">${esc(f.brand)} · ${esc(store)}</p></body></html>`;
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
