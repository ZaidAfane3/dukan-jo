import { describe, expect, it } from "vitest";
import { SETTING_DEFAULTS, type BastahShip } from "@/components/diwan/platformSettings";
import { changedMeanwhile, sameFields, sameValue } from "./sameSetting";

describe("whether a setting changed since a card loaded it", () => {
  it("the order of the fields does not matter, the order of a list does", () => {
    expect(sameValue({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
    expect(sameValue(undefined, { on: true })).toBe(false);
  });

  it("a save without `was` (an old page) is not refused; a null one is compared", () => {
    expect(changedMeanwhile(undefined, { a: 1 })).toBe(false);
    expect(changedMeanwhile({ a: 1 }, { a: 1 })).toBe(false);
    expect(changedMeanwhile({ a: 1 }, { a: 2 })).toBe(true);
    expect(changedMeanwhile(null, { a: 1 })).toBe(true);
    /* a time from the database and the same one from a page's JSON */
    expect(changedMeanwhile({ at: "2026-12-23T10:00:00.000Z" }, { at: new Date("2026-12-23T10:00:00Z") })).toBe(false);
  });

  it("only the fields sent are looked at", () => {
    expect(sameFields({ price: 2 }, { price: 2, rules: 1 }, ["price"])).toBe(true);
    expect(sameFields({ price: 2 }, { price: 3, rules: 1 }, ["price"])).toBe(false);
    expect(sameFields(undefined, { price: 3 }, ["price"])).toBe(false);
  });

  it("a speed's city renamed since is the same city, another choice of cities is not", () => {
    const start = SETTING_DEFAULTS.dukkan_ship;
    const [a, b] = start.cities;
    const at = (cities: string[]) => ({ ...start.levels, express: { ...start.levels.express, cities } });
    const now: BastahShip = { ...start, cities: [{ en: "New name", ar: a.ar }, ...start.cities.slice(1)], former: [{ name: a.en, en: "New name" }], levels: at(["New name"]) };
    expect(sameFields({ levels: at([a.en]) }, now, ["levels"], now)).toBe(true);
    expect(sameFields({ levels: at([b.en]) }, now, ["levels"], now)).toBe(false);
  });
});
