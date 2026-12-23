import { describe, expect, it } from "vitest";
import { byItem, carryMoves, followItems, isWordsKey, itemName, itemNames, MOVE_KEY, pieceAt, pieceKey } from "./moveKeys";
import { sanitizeSection } from "../safeDesign";
import type { SectionConfig } from "./config";

/* What he moved or edited in the designer stays with its tile, banner or product when the list changes order, one is
   removed, or one is left out for customers; a design saved before (named by place) shows as it did until it is edited. */

/* the few parts of a page's elements the names read (these tests run without a browser) */
class El {
  parentElement: El | null = null;
  kids: El[] = [];
  dataset: Record<string, string> = {};
  constructor(public tag: string, item = "", ...kids: El[]) {
    if (item) this.dataset.item = item;
    for (const k of kids) { k.parentElement = this; this.kids.push(k); }
  }
  matches(q: string): boolean {
    return q.split(",").some((s) => { const m = /^\[data-item(?:="(.*)")?\]$/.exec(s); return m ? (m[1] === undefined ? !!this.dataset.item : this.dataset.item === m[1]) : s === this.tag; });
  }
  querySelectorAll(q: string): El[] { return this.kids.flatMap((k) => [...(k.matches(q) ? [k] : []), ...k.querySelectorAll(q)]); }
  querySelector(q: string): El | null { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): El | null { return this.matches(q) ? this : this.parentElement?.closest(q) ?? null; }
  contains(x: El): boolean { return x === this || this.kids.some((k) => k.contains(x)); }
}
const dom = (e: El) => e as unknown as HTMLElement;
const at = { x: 5, y: 3 };
const tile = (name: string) => new El("div", name, new El("img"));
const row = (...names: string[]) => dom(new El("div", "", new El("h2"), ...names.map(tile)));

describe("the names of the pieces", () => {
  it("a piece in an item is named by the item, any other by its place", () => {
    const root = row("ka", "kb");
    const imgs = Array.from(root.querySelectorAll("img"));
    expect(imgs.map((x) => pieceKey(root, x))).toEqual(["img@ka:0", "img@kb:0"]);
    expect(pieceKey(root, root.querySelector("h2")!)).toBe("h:0");
    for (const x of [...imgs, root.querySelector("h2")!]) expect(pieceAt(root, pieceKey(root, x)!)).toBe(x);
  });
  it("a tile left out for customers never hands its picture's place to the next one", () => {
    const store = row("ka", "kc");
    expect(pieceAt(store, "img@kb:0")).toBeNull();
    expect(pieceAt(store, "img@kc:0")).toBe(store.querySelectorAll("img")[1]);
  });
  it("an old name still means the piece at that place, and takes its item's name when the block is edited", () => {
    const root = row("ka", "kb");
    expect(pieceAt(root, "img:1")).toBe(root.querySelectorAll("img")[1]);
    expect(byItem(root, { "img:1": at, "h:0": at, "img:9": at, "img@ka:0": at })).toEqual({ "img@kb:0": at, "h:0": at, "img:9": at, "img@ka:0": at });
    expect(byItem(null, { "img:1": at })).toEqual({ "img:1": at });
  });
  it("a card's button is the same one on the store, where the picture and the name are links", () => {
    const designer = dom(new El("div", "", new El("article", "p7", new El("img"), new El("h3"), new El("button"))));
    const store = dom(new El("div", "", new El("article", "p7", new El("a", "", new El("img")), new El("h3", "", new El("a")), new El("button"))));
    const key = pieceKey(designer, designer.querySelector("button")!)!;
    expect(key).toBe("btn@p7:0");
    expect(pieceAt(store, key)).toBe(store.querySelector("button"));
  });
});

describe("the list changes", () => {
  type Item = { key?: string; image: string };
  const a: Item = { image: "a" }, b: Item = { image: "b" }, c: Item = { image: "c" };
  it("an item with no key of its own is followed by what it is", () => {
    const saved = { "img@i0:0": 1, "h@i2:0": 3, "h:0": 9 };
    expect(followItems(saved, [a, b, c], [c, a, b])).toEqual({ "img@i1:0": 1, "h@i0:0": 3, "h:0": 9 });
    expect(followItems(saved, [a, b, c], [b, c])).toEqual({ "h@i1:0": 3, "h:0": 9 });
    expect(followItems(saved, [a, b, c], [{ image: "a2" } as Item, b, c])).toEqual(saved);
    expect(followItems(saved, [a, b, c], [a, b, c, { image: "d" } as Item])).toEqual(saved);
  });
  it("an item with a key keeps its entries wherever it goes, and takes them away when removed", () => {
    const x = { key: "x" }, y = { key: "y" };
    expect(followItems({ "img@kx:0": 1, "img@ky:0": 2 }, [x, y], [y, x])).toEqual({ "img@kx:0": 1, "img@ky:0": 2 });
    expect(followItems({ "img@kx:0": 1, "img@ky:0": 2 }, [x, y], [y])).toEqual({ "img@ky:0": 2 });
  });
  it("an old design: a move in the panel takes the picture's edit along, a removal takes it away", () => {
    const one = { key: "a", image: "1", label: { en: "", ar: "" }, link: "" }, two = { ...one, key: "b" };
    const s = { id: "t", type: "tiles", visible: true, settings: { title: { en: "", ar: "" }, items: [one, two] }, pics: { "img:0": { x: 1, y: 0, sx: 1, sy: 1, r: 0 } } } as unknown as SectionConfig;
    const to = (items: unknown[]) => ({ ...s, settings: { ...s.settings, items } }) as SectionConfig;
    const root = row("ka", "kb");
    expect(Object.keys(carryMoves(s, to([two, one]), root).pics ?? {})).toEqual(["img@ka:0"]);
    expect(carryMoves(s, to([two]), root).pics).toBeUndefined();
    /* nothing moved in it: the very same block */
    const plain = { ...s, pics: undefined } as SectionConfig;
    expect(carryMoves(s, plain, root)).toBe(plain);
  });
});

describe("what is saved", () => {
  it("both kinds of names are kept, anything else is dropped", () => {
    for (const k of ["h:0", "img:12", "card:1", "img@kabc-1_2:0", "p@i3:1", "btn@p-5:0"]) expect(MOVE_KEY.test(k)).toBe(true);
    for (const k of ["img@x:0", "card@ka:0", "img@k\"]:0", "img@ka", "img:1234", "__proto__"]) expect(MOVE_KEY.test(k)).toBe(false);
    const pic = { x: 1, y: 2, sx: 1, sy: 1, r: 30 };
    const s = sanitizeSection({ id: "t", type: "tiles", settings: { items: [] }, moves: { "p@ka:0": at, "bad@ka:0": at }, pics: { "img@ka:0": pic, "img:1": pic, "h@ka:0": pic } });
    expect(s?.moves).toEqual({ "p@ka:0": at });
    expect(s?.pics).toEqual({ "img@ka:0": pic, "img:1": pic });
  });
  it("words are known in an item too (a title alone in its banner moves by its words, not by its whole line)", () => {
    for (const k of ["h:0", "p:2", "h@i0:0", "p@kab:1"]) expect(isWordsKey(k)).toBe(true);
    for (const k of ["img:0", "img@i0:0", "btn@pa:0", "box:0", "card:1"]) expect(isWordsKey(k)).toBe(false);
  });
  it("an item is named by its place in the saved list, whichever are drawn", () => {
    const items = [{ image: "" }, { image: "b", key: "z" }, { image: "c" }];
    const nameOf = itemNames(items);
    expect(items.filter((x) => x.image).map(nameOf)).toEqual(["kz", "i2"]);
    expect(itemName(undefined, 4)).toBe("i4");
  });
});
