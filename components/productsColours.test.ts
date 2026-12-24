/* The Products page's styles (products.css, instagramImport.css) never give one of the app's colour channels
   (tailwind.config.ts: bg-ink, text-muted…) a value of their own. A whole colour there makes rgb(rgb(…)), which the
   browser drops: the class stops working in everything drawn inside the page (the categories window's Save had dark words
   on its dark button). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");

it("the Products page's styles leave the app's colour channels alone", () => {
  const channels = [...read("../tailwind.config.ts").matchAll(/channel\("([\w-]+)"\)/g)].map((m) => m[1]);
  expect(channels).toContain("ink");
  for (const f of ["products.css", "instagramImport.css"]) {
    const own = [...read(f).matchAll(/(?:^|[\s{;])--([\w-]+)\s*:/g)].map((m) => m[1]);
    expect(own.filter((n) => channels.includes(n)), f).toEqual([]);
  }
});
