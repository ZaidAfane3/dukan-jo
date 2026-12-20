/* The product form while he renames (review round 4, PR #47): a colour's one name box in a store in one language
   (ColoursEditor.tsx), and a size's own code when the size is renamed (sizeMoves.ts). */
import { describe, expect, it } from "vitest";
import { oneNameField } from "./storeEnglish";
import { cleanSkus } from "./reportFacts";
import { moveSizeSkus, sizeMoves } from "./sizeMoves";

/* a stand-in for the browser's storage (ColoursEditor's imports read it) */
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});
const { moveCells, typedColourName } = await import("./ColoursEditor");

/* the one box of a store in one language, as the editor runs it: its language pinned once per colour, then each key */
function typeInOneBox(language: "ar" | "en", c: { id: string; ar: string; en: string }, steps: string[]) {
  const pins = new Map<string, "ar" | "en">();
  let now = { ...c };
  const shown: string[] = [];
  for (const v of steps) {
    const l = oneNameField(pins, language, now);
    now = { ...now, ...typedColourName(now, v, l, true) };
    shown.push(now[oneNameField(pins, language, now)]);
  }
  return { now, shown };
}

describe("a colour's name box in a store in one language", () => {
  it("Arabic store, the usual Blue with its swatch changed: emptied and renamed, the English name stays", () => {
    const { now, shown } = typeInOneBox("ar", { id: "b", ar: "أزرق", en: "Blue" }, ["", "ك"]);
    expect(shown).toEqual(["", "ك"]);
    expect(now).toMatchObject({ ar: "ك", en: "Blue" });
  });
  it("English store: the same the other way round", () => {
    const { now, shown } = typeInOneBox("en", { id: "b", ar: "أزرق", en: "Blue" }, ["", "N", "Na"]);
    expect(shown).toEqual(["", "N", "Na"]);
    expect(now).toMatchObject({ ar: "أزرق", en: "Na" });
  });
  it("a new colour: the other name follows what he types, also through an empty box", () => {
    const { now } = typeInOneBox("ar", { id: "n", ar: "", en: "" }, ["ف", "", "فض"]);
    expect(now).toMatchObject({ ar: "فض", en: "فض" });
  });
  it("an older colour named only in the other language: the box edits that name, also once emptied", () => {
    const { now, shown } = typeInOneBox("ar", { id: "o", ar: "", en: "Teal" }, ["", "Te"]);
    expect(shown).toEqual(["", "Te"]);
    expect(now.en).toBe("Te");
  });
  it("a store in both languages: each box is its own name only", () => {
    expect(typedColourName({ ar: "", en: "Blue" }, "ك", "ar", false)).toEqual({ ar: "ك" });
  });
});

describe("a size's own code when the size is renamed", () => {
  const skus = { "s:Large": "TS-L", "s:Small": "TS-S", "c:ab": "C1" };
  it("renaming Large to XL moves its code to XL, and the save keeps it", () => {
    const prev = [{ name: "Small", quantity: "1" }, { name: "Large", quantity: "2" }];
    const next = [prev[0], { ...prev[1], name: "XL" }];
    const moved = moveSizeSkus(skus, prev, next);
    expect(moved).toEqual({ "s:XL": "TS-L", "s:Small": "TS-S", "c:ab": "C1" });
    expect(cleanSkus(moved, { kind: "clothing", sizes: next.map((z) => ({ name: z.name, quantity: 1 })) })).toEqual({ "s:XL": "TS-L", "s:Small": "TS-S" });
  });
  it("typed letter by letter, through an empty box", () => {
    let sizes = [{ name: "Large", quantity: "" }];
    let now: Record<string, string> = { "s:Large": "TS-L" };
    for (const name of ["Larg", "", "X", "XL"]) {
      const next = [{ ...sizes[0], name }];
      now = moveSizeSkus(now, sizes, next);
      sizes = next;
    }
    expect(now).toEqual({ "s:XL": "TS-L" });
  });
  it("sorted sizes keep their codes; a removed size's code goes; nothing renamed: the same object", () => {
    const a = { name: "Small", quantity: "" };
    const b = { name: "Large", quantity: "" };
    expect(moveSizeSkus(skus, [a, b], [b, a])).toBe(skus);
    expect(moveSizeSkus(skus, [a, b], [a])).toEqual({ "s:Small": "TS-S", "c:ab": "C1" });
    expect(moveSizeSkus(skus, [a], [a, { name: "M", quantity: "" }])).toEqual(skus);
  });
  it("the colour cells move by the same rows", () => {
    const a = { name: "S" };
    const b = { name: "M" };
    expect(sizeMoves([a, b], [b, a])).toEqual([1, 0]);
    expect(sizeMoves([a, b], [a, { name: "L" }])).toEqual([0, 1]);
    const c = { id: "x", ar: "", en: "", hex: "#000000", qty: "", cells: ["3", "5"], images: [] };
    expect(moveCells([c], [a, b], [b, a])[0].cells).toEqual(["5", "3"]);
  });
});
