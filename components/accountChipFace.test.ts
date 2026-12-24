/* The account chip's face, drawn again over its open menu (components/ProfileMenu.tsx face, app/globals.css .dk-acct.is-face).
   Its name box must still cut a long store name with «…» (r3 PR #47: with overflow visible a 40-letter name ran over the
   chevron and out of the pill), and have a little more room than the chip's own so a name that fits is never cut. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8");
const rule = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[2] ?? "";

describe("the account chip's face over the open menu", () => {
  it("cuts a long name with «…» like the chip, never shows it past its box", () => {
    const face = rule(".dk-acct.is-face .dk-an");
    expect(face).not.toMatch(/overflow\s*:\s*visible/);
    expect(face).not.toMatch(/text-overflow\s*:\s*clip/);
    expect(rule(".dk-an")).toMatch(/overflow\s*:\s*hidden/);
    expect(rule(".dk-an")).toMatch(/text-overflow\s*:\s*ellipsis/);
  });
  it("gives the face's name box a little more than the chip's 9rem, and does not shrink it", () => {
    const face = rule(".dk-acct.is-face .dk-an");
    expect(face).toMatch(/max-width\s*:\s*calc\(9rem \+ \dpx\)/);
    expect(face).toMatch(/flex-shrink\s*:\s*0/);
  });
});

describe("the search box on a phone", () => {
  it("narrows to its row, never wider than the page: a text box's own width would hold it open", () => {
    expect(css).toMatch(/@media \(max-width: 760px\) \{ \.dk-isb \{[^}]*min-width: 0;/);
  });
});
