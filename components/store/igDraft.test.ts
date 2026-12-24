/* The Instagram import's draft (igDraft.ts): what a post starts as, what is sent of the review, and what the saved draft
   makes of it. No Instagram, no database. */
import { beforeEach, describe, expect, it } from "vitest";
import { PRODUCT_MAX } from "../records";
import { cleanItem, DRAFT, draftHolder, draftList, draftOps, draftParts, editOf, itemOf, withFreshPost, type DraftFacts, type DraftItem, type Post } from "./igDraft";
import { LISTS, readKind, type Kind } from "./kinds";
import { holdOver, OPS, readOp, runOps, type Op, type OpRule } from "./ops";

(LISTS as Record<string, unknown>).igDraft = draftList;
(OPS as Record<string, Readonly<Record<string, OpRule>>>).igDraft = draftOps;

const post = (id: string, x: Partial<Post> = {}): Post => ({ id, thumb: "https://ig/t", urls: ["https://ig/1", "https://ig/2", "https://ig/3"], type: "CAROUSEL_ALBUM", pictures: 3, at: 0, link: "", name: "Mug", description: "Blue", price: 1234.5, imported: false, ...x });
const item = (id: string, x: Partial<DraftItem> = {}): DraftItem => ({ ...itemOf(post(id)), ...x });
const NOW = 1_800_000_000_000;

let saved: Record<string, string>;
const held = () => holdOver(async (key) => saved[key] ?? null, NOW);
async function ask(parts: object, facts: DraftFacts = {}, id = DRAFT) {
  const read = readOp(JSON.parse(JSON.stringify({ op: "draft", kind: "igDraft", id, ...parts })));
  if (!read) return "not an op";
  const h = held();
  const r = await runOps(h, [read] as Op[], { now: NOW, facts: facts as never });
  if ("no" in r) return r;
  const out = await h.written();
  for (const w of out) saved[w.key] = w.text;
  return out.length ? "written" : "nothing";
}
const draft = () => readKind("igDraft" as Kind, saved["seen-ig-draft"] ?? null) as unknown as DraftItem[];

beforeEach(() => {
  saved = {};
});

describe("a post in the review", () => {
  it("starts with what its caption gives, 100 pieces and every picture in the post's order", () => {
    expect(itemOf(post("1"))).toEqual({ id: "1", urls: ["https://ig/1", "https://ig/2", "https://ig/3"], order: [0, 1, 2], type: "CAROUSEL_ALBUM", name: "Mug", price: "1234.50", sale: "", quantity: "100", unlimited: false, description: "Blue", categories: [], edited: false });
    expect(itemOf(post("1", { urls: [], price: null }))).toMatchObject({ urls: ["https://ig/t"], order: [0], price: "" });
    expect(itemOf(post("1", { price: 2.125 })).price).toBe("2.125");
  });

  it("takes the post's fresh addresses, with his order kept", () => {
    const mine = item("1", { order: [2, 0], name: "His" });
    expect(withFreshPost(mine, post("1"))).toBe(mine);
    expect(withFreshPost(mine, post("1", { urls: ["https://ig/a", "https://ig/b"] }))).toMatchObject({ urls: ["https://ig/a", "https://ig/b"], order: [0], name: "His" });
    expect(withFreshPost(item("1", { order: [2] }), post("1", { urls: ["https://ig/a"] }))).toMatchObject({ order: [0] });
  });

  it("is imported as he typed it, a sale that is no sale left out", () => {
    expect(editOf(item("1", { name: "  A  B ", price: "10", sale: "8", quantity: "4.9", categories: ["Mugs"], order: [1, 0] }))).toMatchObject({ name: "A B", price: 10, sale: 8, quantity: 4, categories: ["Mugs"], pictures: [1, 0] });
    expect(editOf(item("1", { price: "10", sale: "10", quantity: "x" }))).toMatchObject({ sale: null, quantity: 0 });
  });

  it("is checked the same however often it is read", () => {
    const rough = cleanItem({ ...item("1"), order: [9, 1, 1], name: "x".repeat(999), urls: ["a", 5, "b"], unlimited: "yes", more: 1 }) as DraftItem;
    expect(rough).toMatchObject({ urls: ["a", "b"], order: [1], unlimited: false });
    expect(rough.name).toHaveLength(PRODUCT_MAX.name);
    expect(cleanItem({ ...rough })).toEqual(rough);
    expect(cleanItem({ id: "../x" })).toBeNull();
  });
});

describe("the draft as it is kept", () => {
  it("a changed one stays in its place, a new one goes at the end, one that is out is gone", async () => {
    expect(await ask({ put: [item("1"), item("2"), item("3")] })).toBe("written");
    expect(await ask({ put: [item("2", { name: "Two" }), item("4")], out: ["1"] })).toBe("written");
    expect(draft().map((x) => [x.id, x.name])).toEqual([["2", "Two"], ["3", "Mug"], ["4", "Mug"]]);
    /* the same again changes nothing */
    expect(await ask({ put: [item("2", { name: "Two" }), item("4")], out: ["1"] })).toBe("nothing");
    expect(await ask({ clear: true })).toBe("written");
    expect(draft()).toEqual([]);
    expect(await ask({ clear: true })).toBe("nothing");
  });

  it("a late one never brings back a post he imported, and there is a most", async () => {
    await ask({ put: [item("1")] });
    expect(await ask({ put: [item("2"), item("3")] }, { imported: new Set(["2"]) })).toBe("written");
    expect(draft().map((x) => x.id)).toEqual(["1", "3"]);
    expect(await ask({ put: [item("4")] }, { draftMost: 2 })).toMatchObject({ no: "full" });
    expect(await ask({ put: [item("3", { name: "Three" })] }, { draftMost: 1 })).toBe("written");
  });

  it("takes only what a page may send", async () => {
    for (const bad of [{}, { put: [] }, { out: [] }, { put: [item("1"), item("1")] }, { put: [{ id: "a b" }] }, { put: ["1"] }, { out: [1] }, { clear: false }, { clear: true, out: ["1"] }, { put: [item("1")], more: 1 }]) expect(await ask(bad)).toBe("not an op");
    expect(await ask({ clear: true }, {}, "1")).toBe("not an op");
  });

  it("takes the new names of his categories, and is left alone when it has none of them", async () => {
    await ask({ put: [item("1", { categories: ["Women", "Kids"] }), item("2", { categories: ["Men"] })] });
    const h = held();
    await draftHolder.rename(h, new Map([["women", "Ladies"], ["kids", null]]));
    saved["seen-ig-draft"] = (await h.written())[0].text;
    expect(draft().map((x) => x.categories)).toEqual([["Ladies"], ["Men"]]);
    const same = held();
    await draftHolder.rename(same, new Map([["women", "Ladies"]]));
    expect(await same.written()).toEqual([]);
  });
});

describe("what is sent of the review", () => {
  it("only what is not kept as it is", () => {
    const kept = [item("1"), item("2"), item("3")];
    expect(draftParts(kept, kept.map((x) => ({ ...x })))).toEqual([]);
    expect(draftParts(kept, [kept[0], { ...kept[1], name: "Two" }, item("4")])).toEqual([{ out: ["3"], put: [{ ...kept[1], name: "Two" }, item("4")] }]);
    expect(draftParts(kept, [])).toEqual([{ out: ["1", "2", "3"] }]);
  });

  it("in parts that each fit, with every one of them in it once", async () => {
    const many = Array.from({ length: 60 }, (_, i) => item(String(i + 1), { description: "ع".repeat(PRODUCT_MAX.description), urls: ["u".repeat(3000), "v".repeat(3000)] }));
    const parts = draftParts([item("99")], many);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(new TextEncoder().encode(JSON.stringify({ op: "draft", kind: "igDraft", id: DRAFT, ...p })).length).toBeLessThan(200_000);
      expect(await ask(p)).toBe("written");
    }
    expect(draft()).toEqual(many.map((x) => cleanItem({ ...x })));
  });
});

it("an import kept before 24 Dec 2026 ({ v, at, items }) is still there", () => {
  const items = [item("178001"), item("178002", { name: "Mine" })];
  saved["seen-ig-draft"] = JSON.stringify({ v: 1, at: NOW, items });
  expect(draft()).toEqual(items.map((i) => cleanItem(i)));
  saved["seen-ig-draft"] = JSON.stringify({ v: 1, at: NOW, items: "x" });
  expect(draft()).toEqual([]);
});
