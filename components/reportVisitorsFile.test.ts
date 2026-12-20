/* The Visitors report file (components/reportColumns.ts VISITORS), audit round 2 (19 Dec 2026, R19):
   - a period longer than 400 days has one row per month, and each month row (and the Total) counts only the days of the
     period inside that month, never a day before its first or after its last (findings 35 and 40);
   - the server keeps visitors and page views for the last 30 days only (server/storeVisits.ts `days`) and visits for two
     years (`history`): an older day's visitors and page views are "not kept" / «غير محفوظ», never 0, and their Total
     says so instead of adding the kept days up as if they were all of them (finding 44). */
import { describe, expect, it } from "vitest";
import { buildFile, columnsOf, type FileInput, type ReportOrder } from "./reportColumns";
import type { Period } from "./storeNumbers";

const J = (iso: string) => new Date(`${iso}+03:00`).getTime();
const NOW = new Date("2026-12-19T12:00:00+03:00");
const Z = { visitors: 0, visits: 0, views: 0 };
/* the server's answer: `days` the last 30 days (with visitors and views), `history` each day's visits over two years */
const visitsOf = (history: { day: string; visits: number }[], days: { day: string; visitors: number; visits: number; views: number }[] = []) =>
  ({ lastHour: Z, today: Z, yesterday: Z, week: Z, days30: Z, month: Z, minutes: [], hours: [], days, sources: [], products: [], history }) as FileInput["visits"];
const input = (orders: ReportOrder[], extra: Partial<FileInput> = {}): FileInput => ({ lang: "en", orders, products: [], visits: null, carts: null, statement: null, rateBp: 250, now: NOW, ...extra });
const order = (id: number, iso: string) => ({ id, customer: "A", phone: "", total: 10, status: "delivered", channel: 0, pay: "cash", created: J(iso) }) as ReportOrder;

function file(period: Period, i: FileInput, ids = columnsOf(3).map((c) => c.id)) {
  const b = buildFile(3, ids, period, i);
  const [head, ...rows] = b.rows;
  return { b, rows: rows.map((r) => Object.fromEntries(head.map((h, k) => [h, r[k]])) as Record<string, string>) };
}

/* the row of one day (or month) */
const day = (rows: Record<string, string>[], name: string, col = "Day") => rows.find((r) => r[col] === name) ?? {};

describe("Visitors file: one row per month counts only the period's own days (findings 35, 40)", () => {
  it("the first month row leaves out the days before the period starts, and the Total follows", () => {
    const { rows } = file({ kind: "custom", from: "2025-01-15", to: "2026-12-19" }, input([order(1, "2025-01-20T10:00:00")], { visits: visitsOf([{ day: "2025-01-10", visits: 100 }, { day: "2025-01-20", visits: 5 }]) }));
    const jan = day(rows, "January 2025");
    expect(jan.Visits).toBe("5");
    expect(jan.Orders).toBe("1");
    expect(jan["Conversion rate"]).toBe("20%");
    const total = rows[rows.length - 1];
    expect(total.Visits).toBe("5");
    expect(total["Conversion rate"]).toBe("20%");
  });

  it("the last month row leaves out the days after the period ends", () => {
    const { rows } = file({ kind: "custom", from: "2025-01-01", to: "2026-03-10" }, input([], { visits: visitsOf([{ day: "2026-03-05", visits: 7 }, { day: "2026-03-15", visits: 70 }]) }));
    expect(day(rows, "March 2026").Visits).toBe("7");
    expect(rows[rows.length - 1].Visits).toBe("7");
  });

  it("15 Jul 2025 to 10 Dec 2026: July 7, December 0, Total 7 (as the Reports page's visits)", () => {
    const { rows } = file({ kind: "custom", from: "2025-07-15", to: "2026-12-10" }, input([], { visits: visitsOf([{ day: "2025-07-05", visits: 40 }, { day: "2025-07-20", visits: 7 }, { day: "2026-12-15", visits: 50 }]) }), ["day", "visits"]);
    expect(day(rows, "July 2025").Visits).toBe("7");
    expect(day(rows, "December 2026").Visits).toBe("0");
    expect(rows[rows.length - 1]).toEqual({ Day: "Total", Visits: "7" });
  });
});

describe("Visitors file: visitors and page views older than the server keeps are 'not kept', never 0 (finding 44)", () => {
  const SEP: Period = { kind: "month", year: 2026, month: 9 };

  it("a September day: visits as kept, visitors and page views 'Not kept'; their Total says so", () => {
    const { b, rows } = file(SEP, input([], { visits: visitsOf([{ day: "2026-09-10", visits: 40 }]) }));
    expect(rows.find((r) => r.Day === "10 September 2026")).toMatchObject({ Visitors: "Not kept", Visits: "40", "Page views": "Not kept" });
    const total = rows[rows.length - 1];
    expect(total).toMatchObject({ Day: "Total", Visitors: "Not kept", Visits: "40", "Page views": "Not kept" });
    /* a line above the table says why */
    expect(b.top.map(([, v]) => v).join(" ")).toMatch(/last 30 days only/);
  });

  it("in Arabic: «غير محفوظ»", () => {
    const { rows } = file(SEP, input([], { lang: "ar", visits: visitsOf([{ day: "2026-09-10", visits: 40 }]) }));
    const d = day(rows, "10 سبتمبر 2026", "اليوم");
    expect([d["الزوار"], d["الزيارات"], d["مشاهدات الصفحات"]]).toEqual(["غير محفوظ", "40", "غير محفوظ"]);
  });

  it("a period partly kept: the kept days have their numbers, the Total says it is not every day", () => {
    /* November 2026 on 19 Dec: 20-30 Nov are within the last 30 days, 1-19 Nov are not */
    const days = [{ day: "2026-11-25", visitors: 3, visits: 4, views: 9 }];
    const { b, rows } = file({ kind: "month", year: 2026, month: 11 }, input([], { visits: visitsOf([{ day: "2026-11-10", visits: 6 }, { day: "2026-11-25", visits: 4 }], days) }));
    expect(rows.find((r) => r.Day === "10 November 2026")).toMatchObject({ Visitors: "Not kept", Visits: "6", "Page views": "Not kept" });
    expect(rows.find((r) => r.Day === "25 November 2026")).toMatchObject({ Visitors: "3", Visits: "4", "Page views": "9" });
    /* a kept day with no visit is a real 0 */
    expect(rows.find((r) => r.Day === "26 November 2026")).toMatchObject({ Visitors: "0", Visits: "0", "Page views": "0" });
    expect(rows[rows.length - 1]).toMatchObject({ Visitors: "Not kept for every day", Visits: "10", "Page views": "Not kept for every day" });
    expect(b.top.length).toBe(1);
  });

  it("a month row partly kept is 'Not kept' (a part of the month is not the month)", () => {
    const { rows } = file({ kind: "custom", from: "2025-06-01", to: "2026-12-19" }, input([], { visits: visitsOf([{ day: "2026-11-25", visits: 4 }], [{ day: "2026-11-25", visitors: 3, visits: 4, views: 9 }]) }));
    expect(rows.find((r) => r.Day === "November 2026")).toMatchObject({ Visitors: "Not kept", Visits: "4", "Page views": "Not kept" });
    expect(rows.find((r) => r.Day === "December 2026")).toMatchObject({ Visitors: "0", Visits: "0", "Page views": "0" });
  });

  it("the last 30 days are all kept: plain numbers and totals, no line about it", () => {
    const days = [{ day: "2026-12-18", visitors: 10, visits: 12, views: 30 }];
    const { b, rows } = file({ kind: "last30" }, input([], { visits: visitsOf([{ day: "2026-12-18", visits: 12 }], days) }));
    expect(rows.find((r) => r.Day === "20 November 2026")).toMatchObject({ Visitors: "0", Visits: "0", "Page views": "0" });
    expect(rows[rows.length - 1]).toMatchObject({ Visitors: "10", Visits: "12", "Page views": "30" });
    expect(b.top).toEqual([]);
  });
});

describe("Visitors file: visits older than the two years the server sends are 'not kept', never 0 (round 3, finding 30)", () => {
  it("March 2024, made on 19 Dec 2026: Visits 'Not kept' on every day and in the Total, and a line above says why", () => {
    const { b, rows } = file({ kind: "month", year: 2024, month: 3 }, input([], { visits: visitsOf([{ day: "2025-01-05", visits: 9 }]) }), ["day", "visits"]);
    expect(day(rows, "10 March 2024").Visits).toBe("Not kept");
    expect(rows[rows.length - 1]).toEqual({ Day: "Total", Visits: "Not kept" });
    expect(b.top.some(([k, v]) => k === "Visits" && v.includes("731"))).toBe(true);
  });
  it("a day within the two years keeps its visits (0 when none)", () => {
    const { rows } = file({ kind: "month", year: 2025, month: 2 }, input([], { visits: visitsOf([{ day: "2025-02-03", visits: 4 }]) }), ["day", "visits"]);
    expect(day(rows, "3 February 2025").Visits).toBe("4");
    expect(day(rows, "4 February 2025").Visits).toBe("0");
  });
});
