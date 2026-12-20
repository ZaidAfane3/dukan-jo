import { describe, expect, it } from "vitest";
import { fitPageTitle, PAGE_TITLE_MAX, typedPageTitle } from "./InfoPages";

/* The page title box (the Info pages editor and the designer's page panel, review 19 Dec 2026): one more letter at the
   limit is not taken, it never cuts the title back to its last whole word */
describe("typedPageTitle", () => {
  it("keeps a title up to the limit as typed", () => {
    const at = "x".repeat(PAGE_TITLE_MAX);
    expect(typedPageTitle(at, at.slice(0, -1))).toBe(at);
    expect(typedPageTitle("About us", "About u")).toBe("About us");
  });
  it("ignores the one letter typed past the limit (the last word stays)", () => {
    const at = "a".repeat(10) + " " + "b".repeat(PAGE_TITLE_MAX - 11);
    expect(at.length).toBe(PAGE_TITLE_MAX);
    expect(typedPageTitle(`${at}c`, at)).toBeNull();
  });
  it("still ends a longer paste at its last whole word", () => {
    const long = `${"word ".repeat(20)}end`;
    expect(typedPageTitle(long, "")).toBe(fitPageTitle(long));
    expect(typedPageTitle(long, "")!.length).toBeLessThanOrEqual(PAGE_TITLE_MAX);
  });
});
