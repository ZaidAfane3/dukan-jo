import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { themes } from "../themes";
import type { SectionConfig } from "./config";
import { blockOwn } from "./ownChoices";

/* A color the merchant picks for a block: the theme's rule for the words and its rule for what is behind them step aside together. */
const css = readFileSync("app/globals.css", "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));
const about = (...parts: string[]) => rules.filter((r) => parts.every((p) => r.sel.includes(p)));

describe("the merchant's own background and colors in the 26 themes", () => {
  const built = themes.map((t) => ({ id: t.id, c: t.build("ar", { samples: true } as never) })).filter((t) => t.c.theme.fx?.length);
  it("every theme knows when a block's background is the merchant's own, and none of its own backgrounds counts as one", () => {
    expect(built.length).toBeGreaterThan(20);
    for (const { id, c } of built) {
      for (const s of c.sections) {
        const own = blockOwn(c.theme, s).block?.split(" ") ?? [];
        expect(own, `${id} ${s.id}`).not.toContain("bg");
        expect(own, `${id} ${s.id}`).not.toContain("background");
      }
      const picked = { ...c.sections[1], bg: "#1f0433" } as SectionConfig;
      expect(blockOwn(c.theme, picked).block?.split(" "), id).toContain("bg");
    }
  });
  it.each([
    ["souq", '[data-sf="features"]', '[data-sf="perks"]'],
    ["farha", '[data-sf="why"]', '[data-sf="reasons"]'],
  ])("%s lays one block over the next only while both keep the theme's ground", (fx, first, next) => {
    const list = about(`~="${fx}"`, first, next);
    expect(list.length).toBeGreaterThan(5);
    for (const r of list) expect(r.sel.match(/:not\(\[data-sf-own~="bg"\]\)/g)?.length, r.sel).toBeGreaterThanOrEqual(2);
  });
  it.each([
    ["lamsa", '[data-sf="newsletter"] form button', "buttonColor"],
    ["riwaq", '[data-sf="newsletter"] form button', "buttonColor"],
    ["layan", "[data-sf-storywords] [data-sf-button]", "color:button"],
    ["haqiba", "[data-sf-textpanel] :is(a, span).mt-5", "button"],
    ["hadiya", '[data-sf="ask"] h2', "tint"],
  ])("%s: %s keeps the theme's words color only until the merchant picks (%s)", (fx, part, mark) => {
    const colored = about(`~="${fx}"`, part).filter((r) => /(^|[;\s])color:/.test(r.body));
    expect(colored.length).toBeGreaterThan(0);
    for (const r of colored) expect(r.sel, r.body).toContain(`data-sf-own~="${mark}"`);
  });
});
