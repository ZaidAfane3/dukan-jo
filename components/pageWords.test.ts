import { describe, expect, it } from "vitest";
import { sideWritten } from "./pageWords";

/* What counts as written in one language of the page editor: a new policy opens with the template's title in its box, and
   it was saved with no title in the language written first, so customers in it could not open the policy (23 Dec 2026) */
describe("sideWritten", () => {
  const opened = "سياسة الإرجاع";
  it("a new policy: the template's title alone is nothing written; with a text, or changed, it is his", () => {
    expect(sideWritten({ title: opened, text: 0, opened }, true)).toBe(false);
    expect(sideWritten({ title: opened, text: 20, opened }, true)).toBe(true);
    expect(sideWritten({ title: "الإرجاع", text: 0, opened }, true)).toBe(true);
    expect(sideWritten({ title: " ", text: 0, opened }, true)).toBe(false);
  });
  it("a saved page: its title counts as it is", () => {
    expect(sideWritten({ title: opened, text: 0, opened }, false)).toBe(true);
    expect(sideWritten({ title: "", text: 0, opened }, false)).toBe(false);
  });
});
