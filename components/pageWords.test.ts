import { describe, expect, it } from "vitest";
import { pageChanged, sideWritten } from "./pageWords";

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

/* An automated policy never counted as changed: switching it on, hiding it or its address was lost on leaving (23 Dec 2026) */
describe("pageChanged", () => {
  const draft = (x: object = {}) => JSON.stringify({ title: "سياسة الإرجاع", published: true, footer: true, auto: true, address: "", ...x });
  it("an automated policy: opened and left as it was, nothing to ask about, whatever its locked text says", () => {
    expect(pageChanged({ lock: true, draft: draft(), start: draft(), words: false })).toBe(false);
    expect(pageChanged({ lock: true, draft: draft(), start: draft(), words: true })).toBe(false);
  });
  it("an automated policy: switched on, hidden, out of the footer or a new address is a change", () => {
    expect(pageChanged({ lock: true, draft: draft(), start: draft({ auto: false }), words: true })).toBe(true);
    for (const x of [{ published: false }, { footer: false }, { address: "returns" }]) expect(pageChanged({ lock: true, draft: draft(x), start: draft(), words: false })).toBe(true);
  });
  it("a page he writes: its words or its choices", () => {
    expect(pageChanged({ lock: false, draft: draft(), start: draft(), words: false })).toBe(false);
    expect(pageChanged({ lock: false, draft: draft(), start: draft(), words: true })).toBe(true);
    expect(pageChanged({ lock: false, draft: draft({ auto: false }), start: draft(), words: false })).toBe(true);
  });
});
