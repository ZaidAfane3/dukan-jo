import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanBirthday } from "@/server/shoppers";
import { dateLocale } from "./content";
import { agoText } from "./ordersContent";
import { todayD } from "./dash/DatePicker";
import { useFmt } from "./diwan/ui";
import { fallbackName } from "./instagramCaption";
import { fromJordanBox, jordanDayStart, jordanText, toJordanBox, yearEnd, yearsBefore } from "./jordanTime";
import { latestBirthday, storeToday } from "./records";
import { cartRangeStart } from "./storeNumbers";

vi.mock("./Prefs", async (real) => ({ ...(await real<typeof import("./Prefs")>()), usePrefs: () => ({ lang: "en" }) }));

/* Every date a page writes or picks is Jordan's, wherever its reader is: the same cases with the process in four zones */

const jordan = (s: string) => Date.parse(`${s}+03:00`);
const FULL = { day: "numeric", month: "short", year: "numeric" } as const;
const own = process.env.TZ;

describe.each(["UTC", "Asia/Amman", "America/Los_Angeles", "Asia/Tokyo"])("a reader in %s", (zone) => {
  beforeAll(() => void (process.env.TZ = zone));
  afterAll(() => {
    if (own === undefined) delete process.env.TZ;
    else process.env.TZ = own;
  });
  afterEach(() => void vi.useRealTimers());
  const at = (t: number) => vi.useFakeTimers({ toFake: ["Date"] }).setSystemTime(t);
  const local = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

  it("the zone is really set", () => {
    expect(new Date(jordan("2026-12-24T01:00:00")).getDate()).toBe(zone === "UTC" || zone === "America/Los_Angeles" ? 23 : 24);
  });

  it("a day on its own is that day, a moment is Jordan's", () => {
    expect(jordanText("2026-12-31", dateLocale("en"), FULL)).toBe("31 Dec 2026");
    const midnight = jordan("2026-12-24T00:00:00");
    for (const [ms, day] of [[midnight - 1, "23 Dec 2026"], [midnight, "24 Dec 2026"], [midnight + 1, "24 Dec 2026"]] as const) {
      expect(jordanText(ms, dateLocale("en"), FULL)).toBe(day);
      expect(jordanText(new Date(ms).toISOString(), dateLocale("en"), FULL)).toBe(day);
    }
    expect(jordanText(midnight, dateLocale("en"), { hour: "2-digit", minute: "2-digit" })).toBe("00:00");
  });

  it("counts the days ago by Jordan's calendar, never by 24 hours", () => {
    /* 22 Dec 23:00 seen on 24 Dec at 01:00: 26 hours, two days ago; 23 Dec 00:10 seen at 23:50 the next day: yesterday */
    const late = jordan("2026-12-22T23:00:00");
    const early = jordan("2026-12-23T00:10:00");
    expect(agoText(late, "en", jordan("2026-12-24T01:00:00"))).toBe("2 days ago");
    expect(agoText(late, "ar", jordan("2026-12-24T01:00:00"))).toBe("قبل يومين");
    expect(agoText(late, "en", jordan("2026-12-23T23:30:00"))).toBe("Yesterday");
    expect(agoText(early, "en", jordan("2026-12-24T23:50:00"))).toBe("Yesterday");
    expect(agoText(early, "ar", jordan("2026-12-24T23:50:00"))).toBe("أمس");
    expect(agoText(late, "en", jordan("2026-12-23T01:00:00"))).toBe("2 h ago");
    const Ago = () => createElement("i", null, useFmt().ago(new Date(early).toISOString()));
    at(jordan("2026-12-24T23:50:00"));
    expect(renderToStaticMarkup(createElement(Ago))).toBe("<i>yesterday</i>");
    at(jordan("2026-12-23T00:10:59"));
    expect(renderToStaticMarkup(createElement(Ago))).toBe("<i>1 minute ago</i>");
  });

  it("a date and time typed in Diwan is Jordan's, and is shown again as typed", () => {
    expect(fromJordanBox("2026-12-28T10:00")).toBe("2026-12-28T07:00:00.000Z");
    expect(toJordanBox("2026-12-28T07:00:00.000Z")).toBe("2026-12-28T10:00");
    expect(toJordanBox(jordan("2026-12-24T00:30:59"))).toBe("2026-12-24T00:30");
    /* a winter from before October 2022 (UTC+2), and the hour skipped and the hour that came twice */
    expect(fromJordanBox("2021-12-15T10:00")).toBe("2021-12-15T08:00:00.000Z");
    for (const day of ["2022-02-24", "2022-02-25", "2021-10-28", "2021-10-29"]) {
      for (const h of ["02:30", "12:00", "23:59"]) expect(toJordanBox(fromJordanBox(`${day}T${h}`))).toBe(`${day}T${h}`);
    }
    expect(toJordanBox(fromJordanBox("2021-10-29T00:30"))).toBe("2021-10-29T00:30");
    expect([fromJordanBox(""), toJordanBox(null), toJordanBox(""), fromJordanBox("nonsense")]).toEqual([null, "", "", "nonsense"]);
  });

  it("Diwan's dates", () => {
    at(jordan("2026-12-24T00:30:00"));
    const Dates = () => {
      const f = useFmt();
      return createElement("i", null, [f.date("2027-01-31"), f.day(jordan("2026-12-24T00:00:00")), f.day(jordan("2026-12-24T00:00:00") - 1), f.day(jordan("2026-12-22T23:59:59")), f.time(jordan("2026-12-24T00:05:00"))].join("|"));
    };
    const [date, today, yesterday, before, time] = renderToStaticMarkup(createElement(Dates)).replace(/<\/?i>/g, "").split("|");
    expect([date, today, yesterday, before, time]).toEqual(["31 Jan 2027", "Today", "Yesterday", "22 Dec", "00:05"]);
  });

  it("the calendar's today", () => {
    const midnight = jordan("2026-12-24T00:00:00");
    for (const [ms, day] of [[midnight - 1, 23], [midnight, 24], [midnight + 1, 24], [jordan("2026-12-23T20:00:00"), 23], [jordan("2026-12-24T02:00:00"), 24]]) {
      at(ms);
      expect(local(todayD())).toEqual([2026, 12, day]);
    }
  });

  it("the latest birthday the page offers is one the server takes, and the next day is not", () => {
    for (const [now, last, next] of [["2026-12-24T02:00:00", "2016-12-24", "2016-12-25"], ["2026-12-24T23:59:59", "2016-12-24", "2016-12-25"], ["2028-02-29T12:00:00", "2018-02-28", "2018-03-01"]]) {
      at(jordan(now));
      expect([latestBirthday(), cleanBirthday(last), cleanBirthday(next)]).toEqual([last, last, null]);
    }
  });

  it("a post's fallback name, and the carts' ranges", () => {
    expect(fallbackName("en", jordan("2026-12-24T01:00:00"))).toBe("Instagram post 24/12/2026");
    const now = jordan("2026-12-24T01:00:00");
    expect([0, 1, 2].map((r) => cartRangeStart(r, now))).toEqual([jordanDayStart(2026, 12, 18), jordanDayStart(2026, 11, 25), jordanDayStart(2026, 12, 1)]);
    expect(storeToday(new Date(now))).toBe("2026-12-24");
  });
});

it("a year from a day, and years before one", () => {
  expect(["2027-01-01", "2028-01-01", "2025-03-04", "2027-03-01", "2028-02-29"].map(yearEnd)).toEqual(["2027-12-31", "2028-12-31", "2026-03-03", "2028-02-29", "2029-02-28"]);
  expect([yearsBefore("2028-02-29", 10), yearsBefore("2028-02-29", 4), yearsBefore("2026-12-24", 10)]).toEqual(["2018-02-28", "2024-02-29", "2016-12-24"]);
});
