/* A font line a browser can't read is dropped whole, and the text takes the size around it (the huge "?" beside
   Abandoned carts). `inherit` is a value of its own: never one part of a `font` line. */
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = ["components", "app"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith(".css")).map((f) => `${d}/${f}`));

it("no font line mixes inherit with other parts", () => {
  expect(css.length).toBeGreaterThan(15);
  const bad = css.flatMap((f) =>
    [...readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/[;{\s]font:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => /\binherit\b/.test(v) && !/^inherit(\s*!important)?$/.test(v)).map((v) => `${f}: ${v}`));
  expect(bad).toEqual([]);
});
