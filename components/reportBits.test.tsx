/* The Reports page's change badges (reportBits.tsx Change, fed by changeOf): a whole percent rounded once, half away from
   zero, from the exact pair of amounts (storeNumbers.ts percentChange(now, before, 0)), never a 1-decimal percent
   rounded a second time (102.45 against 100 was shown as +3%; −2.5% as −2% while +2.5% showed +3%). */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Change, changeOf, pointed } from "./reportBits";

const shown = (now: number | null, before: number | null) =>
  renderToStaticMarkup(createElement(Change, { value: changeOf(now, before), none: "none" })).replace(/<[^>]+>/g, "");

/* review of PR #52, 23 Dec 2026: on a phone a tap keeps its place; a year's day 300 kept into this month's 23 days wrote an
   invalid date and the page fell to the error screen */
it("a chart's pointed place is kept only while the chart has it", () => {
  expect(pointed(300, 365)).toBe(300);
  expect(pointed(300, 23)).toBeNull();
  expect(pointed(23, 23)).toBeNull();
  expect(pointed(22, 23)).toBe(22);
  expect(pointed(0, 0)).toBeNull();
  expect(pointed(null, 23)).toBeNull();
});

describe("change badge: rounded once, half away from zero", () => {
  it("102.45 vs 100 is +2%; 97.5 vs 100 is −3%; 102.5 vs 100 is +3%", () => {
    expect(shown(102.45, 100)).toBe("+2%");
    expect(shown(97.5, 100)).toBe("−3%");
    expect(shown(102.5, 100)).toBe("+3%");
  });

  it("no change is 0%; nothing earlier (or no figure) to compare with is no badge", () => {
    expect(shown(100, 100)).toBe("0%");
    expect(changeOf(0, 0)).toBe(0);
    expect(changeOf(5, 0)).toBeNull();
    expect(changeOf(null, 100)).toBeNull();
    expect(changeOf(100, null)).toBeNull();
    expect(shown(5, 0)).toBe("none");
  });

  it("a fall of less than half a percent is 0% (no −0%)", () => {
    expect(shown(99.6, 100)).toBe("0%");
    expect(shown(99.5, 100)).toBe("−1%");
  });
});
