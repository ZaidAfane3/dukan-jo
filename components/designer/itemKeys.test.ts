import { describe, expect, it } from "vitest";
import { keysFor } from "./itemKeys";
import { pickPicture, picturesReading, whileReading } from "./image";
import { imageRules } from "../safe";

describe("the keys of a list's cards", () => {
  const list = () => {
    const known = new WeakMap<object, number>();
    let was: number[] = [];
    let last = 0;
    return (l: object[]) => (was = keysFor(l, known, was, () => ++last));
  };
  const a = { n: "a" }, b = { n: "b" }, c = { n: "c" };

  it("stay with their items when one is removed, moved or put back", () => {
    const keys = list();
    const [ka, kb, kc] = keys([a, b, c]);
    expect(new Set([ka, kb, kc]).size).toBe(3);
    expect(keys([b, c])).toEqual([kb, kc]);
    expect(keys([c, b])).toEqual([kc, kb]);
    /* undo */
    expect(keys([a, b, c])).toEqual([ka, kb, kc]);
  });
  it("go to the changed copy of an item, at its place", () => {
    const keys = list();
    const [ka, kb] = keys([a, b]);
    expect(keys([a, { ...b, n: "b2" }])).toEqual([ka, kb]);
    /* every item made again (the swapped texts): the same cards stay open */
    expect(keys([{ ...a }, { ...b }])).toEqual([ka, kb]);
  });
  it("are new for an item added, and never given twice", () => {
    const keys = list();
    const [ka, kb] = keys([a, b]);
    const three = keys([a, b, c]);
    expect(three.slice(0, 2)).toEqual([ka, kb]);
    expect(new Set(three).size).toBe(3);
    expect(new Set(keys([c, { n: "new" }, a])).size).toBe(3);
    const twice = keys([a, a]);
    expect(new Set(twice).size).toBe(2);
    expect(keys([a, a])).toEqual(twice);
  });
});

describe("a picture being read", () => {
  it("holds Save until it is read, also when it fails", async () => {
    let end = () => {};
    const one = whileReading(() => new Promise<void>((r) => (end = r)));
    const bad = whileReading(async () => { throw new Error("x"); }).catch(() => "failed");
    expect(picturesReading()).toBe(true);
    expect(await bad).toBe("failed");
    expect(picturesReading()).toBe(true);
    end();
    await one;
    expect(picturesReading()).toBe(false);
  });
  it("that can't be drawn is refused, not thrown", async () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    /* Node has no Image: drawing it throws */
    expect(await pickPicture(new File([png], "a.png", { type: "image/png" }), imageRules.picture, 100, "image/png")).toEqual({ problem: "broken" });
    expect(picturesReading()).toBe(false);
  });
});
