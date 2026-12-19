import { describe, expect, it } from "vitest";
import { absoluteFontUrls, reportTable, type ReportInputs, type SavedReport } from "./reportFiles";
import type { ReportOrder } from "./reportColumns";

/* ---------- the lines above the table (audit round 2, findings 37 and 43, R19) ---------- */

const J = (iso: string) => new Date(`${iso}+03:00`).getTime();
const NOW = new Date("2026-12-19T12:00:00+03:00");
const ORDER = { id: 1, customer: "Ali", phone: "", total: 52.5, status: "delivered", channel: 0, pay: "cash", created: J("2026-12-15T10:00:00") } as ReportOrder;
const inputs = (lang: "ar" | "en"): ReportInputs => ({ lang, orders: [ORDER], products: [], visits: null, signedIn: false, storeName: "Shop", now: NOW });
const meta = async (r: SavedReport, lang: "ar" | "en" = "en") => Object.fromEntries((await reportTable(r, inputs(lang)))?.meta ?? []);

describe("a file names its real Jordan days and when it was made (findings 37, 43)", () => {
  /* a 'Last 7 days' Payments report saved on 1 Nov, downloaded on 19 Dec: it covers 13-19 Dec */
  const weekly: SavedReport = { id: J("2026-11-01T10:00:00"), name: "Weekly payments", section: 5, range: 0, format: 0 };

  it("a fixed period names its days; the save time and the file's own time are two lines", async () => {
    const m = await meta(weekly);
    expect(m.Period).toBe("Last 7 days: Dec 13 – 19, 2026");
    expect(m["Report saved"]).toBe("01/11/2026, 10:00:00");
    expect(m["File made"]).toBe("19/12/2026, 12:00:00");
    expect(m.Created).toBeUndefined();
  });

  it("in Arabic", async () => {
    const m = await meta(weekly, "ar");
    expect(m["الفترة"]).toBe("آخر 7 أيام: 13 – 19 ديسمبر 2026");
    expect(m["حُفظ التقرير"]).toContain("2026");
    expect(m["أُنشئ الملف"]).toContain("19");
  });

  it("the file's time is Jordan time: 23:30 UTC on 19 Dec is 20 Dec in Amman", async () => {
    const t = await reportTable(weekly, { ...inputs("en"), now: new Date("2026-12-19T23:30:00Z") });
    const m = Object.fromEntries(t?.meta ?? []);
    expect(m["File made"]).toBe("20/12/2026, 02:30:00");
    expect(m.Period).toBe("Last 7 days: Dec 14 – 20, 2026");
  });

  it("every other period names its first and last day too", async () => {
    const r = (range: number, period?: SavedReport["period"]): SavedReport => ({ id: J("2026-11-01T10:00:00"), name: "R", section: 5, range, format: 0, ...(period ? { period } : {}) });
    expect((await meta(r(1))).Period).toBe("Last 30 days: Nov 20 – Dec 19, 2026");
    expect((await meta(r(2))).Period).toBe("This month: Dec 1 – 19, 2026");
    expect((await meta(r(3, { kind: "month", year: 2026, month: 11 }))).Period).toBe("November 2026: Nov 1 – 30, 2026");
    expect((await meta(r(4, { kind: "quarter", year: 2026, quarter: 4 }))).Period).toBe("Q4 2026: Oct 1 – Dec 19, 2026");
    expect((await meta(r(5, { kind: "year", year: 2025 }))).Period).toBe("2025: Jan 1 – Dec 31, 2025");
    /* a custom range is its days already */
    expect((await meta(r(6, { kind: "custom", from: "2025-12-28", to: "2026-01-03" }))).Period).toBe("Dec 28, 2025 – Jan 3, 2026");
    expect((await meta(r(3, { kind: "month", year: 2026, month: 11 }), "ar"))["الفترة"]).toBe("نوفمبر 2026: 1 – 30 نوفمبر 2026");
  });

  it("the report's name and store stay the first two lines (the PDF page reads them there)", async () => {
    const t = await reportTable(weekly, inputs("en"));
    expect(t?.meta.slice(0, 2)).toEqual([["Report", "Weekly payments"], ["Store", "Shop"]]);
  });
});

const SHEET = "http://localhost:3000/_next/static/css/app.css";

describe("absoluteFontUrls (the PDF report's font)", () => {
  it("turns the stylesheet's ../media/ addresses into whole ones under /_next/static/media/", () => {
    const rule = `@font-face { font-family: "Readex Pro"; src: url("../media/abc123-s.p.woff2") format("woff2"); unicode-range: U+600-6FF; }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/abc123-s.p.woff2")`);
    expect(out).not.toContain("../media/");
    expect(out).toContain(`format("woff2")`);
  });

  it("handles unquoted and single-quoted urls and several in one rule", () => {
    const rule = `@font-face { src: url(../media/a.woff2) format("woff2"), url('../media/b.woff') format("woff"); }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/a.woff2")`);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/b.woff")`);
  });

  it("leaves whole addresses and data: fonts as they are", () => {
    const rule = `@font-face { src: url("https://cdn.example/x.woff2"), url(data:font/woff2;base64,AAAA); }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("https://cdn.example/x.woff2")`);
    expect(out).toContain("url(data:font/woff2;base64,AAAA)");
  });
});
