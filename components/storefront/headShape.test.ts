import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { themes } from "../themes";
import { headShape } from "./headShape";

const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const designs = themes.flatMap((t) => [false, true].map((samples) => ({ id: t.id, c: t.build("ar", { samples }) }))).filter((x) => x.c.theme.fx?.length);
const shape = (c: (typeof designs)[number]["c"]) => headShape(c, c.nav.cartLook === "text").split(" ");
/* the rules of the themes, one selector at a time (commas inside :is(…) do not part them) */
const parted = (sel: string) => {
  const out = [""];
  let deep = 0;
  for (const ch of sel) {
    if (ch === "(" || ch === "[") deep++;
    if (ch === ")" || ch === "]") deep--;
    if (ch === "," && !deep) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim());
};
const rules = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => parted(sel.trim()).filter((s) => s.includes("[data-sf-fx~=")).map((s) => ({ s, body })));
const themesOf = (s: string) => [...s.matchAll(/data-sf-fx~="([\w]+)"/g)].map((m) => m[1]);
const inHead = (s: string) => /(?<![-\w"])header\b|\[data-spot="header"\]/.test(s);
const cartPart = /aria-label\^="(?:السلة|Cart)"|aria-label\$=": 0"/;

describe("a theme's header CSS and the header the merchant builds", () => {
  it("every shape a theme's CSS asks for is one that theme ships with", () => {
    const wrong: string[] = [];
    for (const { s } of rules) for (const m of s.replace(/:not\(\[data-sf-headshape~="[^"]+"\]\)/g, "").matchAll(/data-sf-headshape~="([^"]+)"/g)) for (const id of themesOf(s)) {
      const mine = designs.filter((d) => d.id === id);
      if (mine.length && !mine.every((d) => shape(d.c).includes(m[1]))) wrong.push(`${id} asks for ${m[1]}`);
    }
    expect([...new Set(wrong)]).toEqual([]);
    expect(css).toContain("data-sf-headshape~=");
  });

  it("a button of the header is put at a place of its own only in the shape it was drawn for", () => {
    const wrong = rules.filter(({ s, body }) => inHead(s) && /\[data-search-zone\]|button\[lang\]|data-account-button/.test(s) && !/::(before|after)/.test(s) && /position:\s*absolute|(?:^|[;\s])order:/.test(body) && !s.includes("data-sf-headshape~=")).map((x) => x.s);
    expect(wrong).toEqual([]);
  });

  it("a cart icon is hidden or its count moved only where the theme draws its own (the button's own svg, or the svg in its span)", () => {
    const wrong = rules.filter(({ s, body }) => inHead(s) && cartPart.test(s) && /visibility:\s*hidden|display:\s*none|position:\s*absolute/.test(body) && !s.includes("data-sf-bottombar") && !s.includes("data-sf-rowcart") && !/:has\(> (?:span > )?svg|\.relative|svg > \*/.test(s)).map((x) => x.s);
    expect(wrong).toEqual([]);
  });

  it("the words follow what the merchant picked", () => {
    const c = themes.find((t) => t.id === "riwaq")!.build("ar", { samples: true });
    expect(shape(c)).toContain("below:center:icon:icon");
    expect(headShape({ ...c, nav: { ...c.nav, style: "button" } }, false).split(" ")).toEqual(expect.arrayContaining(["nav-button", "button:center:icon:icon"]));
    expect(headShape({ ...c, nav: { ...c.nav, place: "start" } }, true).split(" ")).toEqual(expect.arrayContaining(["links-start", "cart-text", "start:center:text:icon"]));
    expect(headShape({ ...c, identity: { ...c.identity, align: "end" }, nav: { ...c.nav, searchLook: "bar" } }, false).split(" ")).toEqual(expect.arrayContaining(["name-end", "search-bar", "bar-cart", "start:end:icon:bar"]));
    expect(headShape({ ...c, header: { ...c.header, background: "#1f0433", overCover: true } }, false).split(" ")).toEqual(expect.arrayContaining(["bar", "cover"]));
  });
});
