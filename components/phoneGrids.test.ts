/* A grid with columns only from a breakpoint has one column on a phone that grows with its longest line (a store's name on
   one line in the preview): the setup's steps and the page editor went past the screen (23 Dec 2026). `grid-cols-1` and
   minmax(0, …) keep it at the screen's width. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const setup = readdirSync("components")
  .filter((f) => /^Onboarding\w*\.tsx$/.test(f))
  .map((f) => readFileSync(`components/${f}`, "utf8"))
  .join("\n");

describe("one-column grids on a phone", () => {
  it("every form-beside-preview grid of the setup keeps the screen's width", () => {
    const grids = setup.match(/className="[^"]*\bgrid\b[^"]*\blg:grid-cols-\[[^"]*"/g) ?? [];
    expect(grids.length).toBe(6);
    for (const g of grids) {
      expect(g).toMatch(/ grid-cols-1 /);
      expect(g).not.toMatch(/\[1fr|_1(\.\d+)?fr/);
    }
  });
  it("a box beside a fixed start (the link, the phones) shrinks with the screen", () => {
    expect(setup.match(/className="[^"]*\bflex-1 bg-transparent/g)?.filter((c) => !/min-w-0/.test(c))).toEqual([]);
  });
  it("the Info pages editor does too (its page address is one long line)", () => {
    expect(readFileSync("components/InfoPageEditor.tsx", "utf8")).toMatch(/<form ref=\{formRef\}[^>]*className="grid grid-cols-1 /);
  });
  it("an open step's form touches its row: the space above it is inside the panel", () => {
    expect(setup).toMatch(/rounded-b-2xl border border-t-0[^"]* pt-5 [^"]*first-child[^"]*"/);
  });
});
