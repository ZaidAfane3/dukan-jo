/* The saved-report list (components/ReportsPanels.tsx Manage) dates each report by the Jordan day it was made, like the
   file's own "Report saved" line, whatever time zone the browser is set to. */
process.env.TZ = "America/New_York";
import { describe, expect, it } from "vitest";
import { jordanDayKey } from "./jordanTime";

const { savedReportDay } = await import("./ReportsPanels");

describe("saved reports: the creation day in Jordan time", () => {
  it("a report made at 01:30 on 20 Dec Jordan time shows 20 Dec in a New York browser", () => {
    const t = Date.parse("2026-12-20T01:30:00+03:00");
    expect(new Date(t).getDate()).toBe(19); /* the browser's own day is the 19th */
    expect(jordanDayKey(t)).toBe("2026-12-20");
    expect(savedReportDay(t, "en")).toBe("20 Dec 2026");
    expect(savedReportDay(t, "ar")).toContain("20");
    expect(savedReportDay(t, "ar")).toContain("2026");
  });
});
