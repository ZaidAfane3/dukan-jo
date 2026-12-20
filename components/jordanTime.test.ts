/* Jordan time for every day and period of the reports (owner, 19 Dec 2026). The machine's own time zone is set far from
   Jordan's here (New York), so nothing below can pass by reading the browser's zone. */
process.env.TZ = "America/New_York";

import { describe, expect, it } from "vitest";
import { dayNumberOfKey, dayNumberStart, jordanDayKey, jordanDayNumber, jordanDays, jordanDayStart, jordanParts } from "./jordanTime";
import { cleanPeriod, periodSpans, previousSpan, rangeSpan } from "./storeNumbers";

const H = 3_600_000;
const DAY = 24 * H;

describe("jordanTime", () => {
  it("starts a Jordan day at its own midnight (UTC+3 since Oct 2022), not the browser's", () => {
    expect(new Date(0).getTimezoneOffset()).not.toBe(-180);
    expect(jordanDayStart(2026, 12, 1)).toBe(Date.UTC(2026, 10, 30, 21));
    expect(jordanDayStart(2026, 1, 1)).toBe(Date.UTC(2025, 11, 31, 21));
    /* the day before rolls over months and years like Date */
    expect(jordanDayStart(2026, 1, 0)).toBe(jordanDayStart(2025, 12, 31));
    expect(jordanDayStart(2026, 13, 1)).toBe(jordanDayStart(2027, 1, 1));
  });

  it("puts 23:59:59.999 and 00:00 in Amman on two different days and months", () => {
    const newYear = jordanDayStart(2027, 1, 1);
    expect(jordanDayKey(newYear - 1)).toBe("2026-12-31");
    expect(jordanDayKey(newYear)).toBe("2027-01-01");
    expect(jordanParts(newYear - 1)).toMatchObject({ y: 2026, m: 12, d: 31, h: 23, min: 59 });
    expect(jordanParts(newYear)).toMatchObject({ y: 2027, m: 1, d: 1, h: 0, min: 0 });
    /* in UTC that moment is still 31 December, 21:00 */
    expect(new Date(newYear).toISOString()).toBe("2026-12-31T21:00:00.000Z");
  });

  it("a day whose midnight a clock change skipped (25 Feb 2022, 00:00 → 01:00) starts at its first hour", () => {
    expect(jordanDayStart(2022, 2, 25)).toBe(Date.UTC(2022, 1, 24, 22));
    expect(jordanParts(jordanDayStart(2022, 2, 25))).toMatchObject({ d: 25, h: 1 });
    expect(jordanDayKey(jordanDayStart(2022, 2, 25) - 1)).toBe("2022-02-24");
    /* a 23-hour day */
    expect(jordanDayStart(2022, 2, 26) - jordanDayStart(2022, 2, 25)).toBe(23 * H);
  });

  it("a day whose first hour came twice (29 Oct 2021, 01:00 → 00:00) starts at the first one and has 25 hours", () => {
    expect(jordanDayStart(2021, 10, 29)).toBe(Date.UTC(2021, 9, 28, 21));
    expect(jordanDayStart(2021, 10, 30) - jordanDayStart(2021, 10, 29)).toBe(25 * H);
    expect(jordanDayKey(Date.UTC(2021, 9, 28, 22))).toBe("2021-10-29");
  });

  it("walks the days of a span one Jordan day at a time, across clock changes", () => {
    const feb = jordanDays({ from: jordanDayStart(2022, 2, 1), to: jordanDayStart(2022, 3, 1) });
    expect(feb).toHaveLength(28);
    expect(feb.every((d, i) => i === 0 || d.from === feb[i - 1].to)).toBe(true);
    expect(feb[24].to - feb[24].from).toBe(23 * H);
    const oct = jordanDays({ from: jordanDayStart(2021, 10, 1), to: jordanDayStart(2021, 11, 1) });
    expect(oct).toHaveLength(31);
    expect(oct.reduce((n, d) => n + (d.to - d.from), 0)).toBe(31 * DAY + H);
  });

  it("reads and writes YYYY-MM-DD days and day numbers", () => {
    expect(dayNumberOfKey("2026-12-19")).toBe(jordanDayNumber(jordanDayStart(2026, 12, 19)));
    expect(dayNumberOfKey("2026-02-30")).toBeNull();
    expect(dayNumberOfKey("19/12/2026")).toBeNull();
    expect(dayNumberStart(dayNumberOfKey("2026-12-19") ?? 0)).toBe(jordanDayStart(2026, 12, 19));
  });
});

describe("periods (Jordan days)", () => {
  /* 19 December 2026, 00:30 in Amman: still 18 December in New York and in UTC */
  const now = jordanDayStart(2026, 12, 19) + 30 * 60_000;

  it("the last 7 / 30 / 365 days end with today in Jordan, and compare with as many days before", () => {
    expect(rangeSpan(0, now)).toEqual({ from: jordanDayStart(2026, 12, 13), to: jordanDayStart(2026, 12, 20) });
    expect(previousSpan(0, now)).toEqual({ from: jordanDayStart(2026, 12, 6), to: jordanDayStart(2026, 12, 13) });
    expect(rangeSpan(1, now).from).toBe(jordanDayStart(2026, 11, 20));
    expect(rangeSpan(3, now).from).toBe(jordanDayStart(2025, 12, 20));
  });

  it("this month: 1–19 December beside 1–19 November", () => {
    expect(periodSpans({ kind: "thisMonth" }, now)).toEqual({
      span: { from: jordanDayStart(2026, 12, 1), to: jordanDayStart(2026, 12, 20) },
      prev: { from: jordanDayStart(2026, 11, 1), to: jordanDayStart(2026, 11, 20) },
    });
    /* 31 March: never runs into March from February's side */
    const march31 = jordanDayStart(2026, 3, 31) + 12 * H;
    expect(periodSpans({ kind: "thisMonth" }, march31).prev).toEqual({ from: jordanDayStart(2026, 2, 1), to: jordanDayStart(2026, 3, 1) });
  });

  it("any past month, quarter or year is whole, beside the whole one before it", () => {
    expect(periodSpans({ kind: "month", year: 2026, month: 3 }, now)).toEqual({
      span: { from: jordanDayStart(2026, 3, 1), to: jordanDayStart(2026, 4, 1) },
      prev: { from: jordanDayStart(2026, 2, 1), to: jordanDayStart(2026, 3, 1) },
    });
    expect(periodSpans({ kind: "month", year: 2026, month: 1 }, now).prev.from).toBe(jordanDayStart(2025, 12, 1));
    expect(periodSpans({ kind: "quarter", year: 2026, quarter: 2 }, now)).toEqual({
      span: { from: jordanDayStart(2026, 4, 1), to: jordanDayStart(2026, 7, 1) },
      prev: { from: jordanDayStart(2026, 1, 1), to: jordanDayStart(2026, 4, 1) },
    });
    expect(periodSpans({ kind: "quarter", year: 2026, quarter: 1 }, now).prev.from).toBe(jordanDayStart(2025, 10, 1));
    expect(periodSpans({ kind: "year", year: 2025 }, now)).toEqual({
      span: { from: jordanDayStart(2025, 1, 1), to: jordanDayStart(2026, 1, 1) },
      prev: { from: jordanDayStart(2024, 1, 1), to: jordanDayStart(2025, 1, 1) },
    });
  });

  it("the current month, quarter or year ends today, and compares with the same days of the one before", () => {
    expect(periodSpans({ kind: "quarter", year: 2026, quarter: 4 }, now)).toEqual({
      span: { from: jordanDayStart(2026, 10, 1), to: jordanDayStart(2026, 12, 20) },
      /* 80 days: 1 July – 18 September */
      prev: { from: jordanDayStart(2026, 7, 1), to: jordanDayStart(2026, 9, 19) },
    });
    expect(periodSpans({ kind: "year", year: 2026 }, now).span).toEqual({ from: jordanDayStart(2026, 1, 1), to: jordanDayStart(2026, 12, 20) });
    /* a month still to come is empty */
    const future = periodSpans({ kind: "month", year: 2027, month: 2 }, now);
    expect(future.span.to).toBe(future.span.from);
  });

  it("a custom range covers both its days, and compares with as many days just before", () => {
    expect(periodSpans({ kind: "custom", from: "2026-12-01", to: "2026-12-10" }, now)).toEqual({
      span: { from: jordanDayStart(2026, 12, 1), to: jordanDayStart(2026, 12, 11) },
      prev: { from: jordanDayStart(2026, 11, 21), to: jordanDayStart(2026, 12, 1) },
    });
    /* one day */
    expect(periodSpans({ kind: "custom", from: "2026-12-05", to: "2026-12-05" }, now).span).toEqual({ from: jordanDayStart(2026, 12, 5), to: jordanDayStart(2026, 12, 6) });
  });

  it("a kept period is cleaned: wrong months, quarters, years or days are refused", () => {
    expect(cleanPeriod({ kind: "month", year: 2026, month: 12 })).toEqual({ kind: "month", year: 2026, month: 12 });
    expect(cleanPeriod({ kind: "month", year: 2026, month: 13 })).toBeNull();
    expect(cleanPeriod({ kind: "quarter", year: 2026, quarter: 5 })).toBeNull();
    expect(cleanPeriod({ kind: "year", year: 1.5 })).toBeNull();
    expect(cleanPeriod({ kind: "custom", from: "2026-12-10", to: "2026-12-01" })).toBeNull();
    expect(cleanPeriod({ kind: "custom", from: "2026-12-01", to: "2026-12-10", x: 1 })).toEqual({ kind: "custom", from: "2026-12-01", to: "2026-12-10" });
    expect(cleanPeriod({ kind: "nope" })).toBeNull();
  });
});
