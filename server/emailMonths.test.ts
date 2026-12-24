import { expect, it } from "vitest";
import { nextCodeLine } from "./emailWords";

it("emails name the months as the rest of the app does (components/jordanTime.ts dateLocale)", () => {
  expect(nextCodeLine("ar", "ABC", "2026-12-31")).toContain("31 ديسمبر 2026");
  expect(nextCodeLine("en", "ABC", "2026-12-31")).toContain("31 December 2026");
});
