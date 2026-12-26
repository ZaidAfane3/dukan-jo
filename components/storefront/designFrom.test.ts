/* A design kept anywhere, made whole: the same as the one the pages read today (storage.ts), and done twice the same. */
import { expect, it } from "vitest";
import { themes } from "../themes";
import { defaultConfig } from "./config";
import { designFrom } from "./designFrom";
import { designFrom as today } from "./storage";

const KEPT: [string, unknown][] = [
  ["nothing", null],
  ["not a design", "x"],
  ["a list", []],
  ["an empty one", {}],
  ["the starter", defaultConfig],
  ["no blocks at all", { ...defaultConfig, sections: [] }],
  ["an old hero, announcement and pattern", { sections: [{ id: "h", type: "hero", visible: true, settings: { background: "#112233" } }], announcement: { show: true, text: { en: "Hi", ar: "أهلا" }, link: "all" }, texture: { pattern: true } }],
  ["parts that can't be right", { theme: { background: "#000000", primary: 5, radius: "huge" }, sections: [{ type: "nope" }, 3], drawer: { items: "x" }, footer: { columns: {} } }],
  ["half a side menu", { drawer: { items: [{ kind: "links", visible: false }] } }],
  /* made whole first: an item without a key gets one of its own at each reading */
  ...themes.flatMap((t) => (["ar", "en"] as const).map((l): [string, unknown] => [`${t.id} ${l}`, today(t.build(l, { samples: true }))])),
];

it.each(KEPT)("%s", (_, kept) => {
  const whole = designFrom(kept);
  expect(whole).toEqual(today(kept));
  expect(designFrom(whole)).toEqual(whole);
  /* as it comes back from its text too */
  const text = JSON.stringify(whole);
  expect(JSON.stringify(designFrom(JSON.parse(text)))).toBe(text);
});

it("nothing kept is the starter design, a copy of its own", () => {
  const whole = designFrom(null);
  expect(whole).toEqual(designFrom(defaultConfig));
  expect(whole).not.toBe(defaultConfig);
});
