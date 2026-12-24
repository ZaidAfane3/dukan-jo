import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedSetup } from "../setup";
import { KINDS, sampleOf, samplesFor } from "./storyContent";
import { cleanDraft, draftIntoSetup, DRAFT_KEY, EMPTY_DRAFT, hasDraft, KIND_IDS, productReady, readDraft, startsOver, writeDraft, type StoryDraft } from "./storyDraft";
import { kindOf } from "./useStory";

const DAY = 24 * 60 * 60 * 1000;
const photo = "/demo/perfume/p1.jpg";
const full: StoryDraft = {
  name: "عطور ليلى",
  kinds: ["perfume"],
  sells: "شموع",
  slug: "layla-scents",
  color: "#b0265e",
  about: "عطور مختارة",
  aboutLang: "ar",
  products: [{ id: "rose", name: "حديقة الورد", price: "48", image: photo, qty: "12" }],
  pays: ["cliq", "cash"],
};
const setup: SavedSetup = { name: "", description: "", color: "#ae72ff", phone: "", slug: "", done: [false, false, false, false, false, false], product: null, shipping: null, pays: [] };

describe("the story's draft", () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("comes back as it was typed", () => {
    expect(writeDraft(full)).toBe(true);
    expect(readDraft()).toEqual(full);
  });
  it("is forgotten after two weeks", () => {
    kept.set(DRAFT_KEY, JSON.stringify({ at: Date.now() - 13 * DAY, draft: full }));
    expect(readDraft().name).toBe(full.name);
    kept.set(DRAFT_KEY, JSON.stringify({ at: Date.now() - 15 * DAY, draft: full }));
    expect(readDraft()).toEqual(EMPTY_DRAFT);
    expect(kept.has(DRAFT_KEY)).toBe(false);
  });
  it("starts over when the landing page is refreshed or opened anew, not when he comes back to it", () => {
    const origin = "https://bastah.co";
    const load = (path: string, type: string, referrer = "") => startsOver({ path, type, referrer, origin });
    expect(load("/", "reload", `${origin}/signup`)).toBe(true);
    expect(load("/en", "reload")).toBe(true);
    expect(load("/", "navigate")).toBe(true);
    expect(load("/", "navigate", "https://www.google.com/")).toBe(true);
    expect(load("/", "navigate", `${origin}/signup`)).toBe(false);
    expect(load("/", "back_forward")).toBe(false);
    expect(load("/signup", "reload")).toBe(false);
    expect(load("/enamel", "reload")).toBe(false);
  });
  it("reads a draft from before what he sells was asked", () => {
    const { kinds: _k, sells: _s, ...old } = full;
    expect(cleanDraft(old)).toEqual({ ...full, kinds: [], sells: "" });
  });
  it("drops anything that is not a draft's", () => {
    const d = cleanDraft({ ...full, kinds: ["perfume", "weapons", 3], slug: "a--b", color: "red;x", pays: ["cash", "gold"], products: [{ id: "x", image: "javascript:alert(1)" }, { id: "y", image: photo, name: 5, price: "abc", qty: "-3" }] });
    expect(d).toMatchObject({ kinds: ["perfume"], slug: "", color: "", pays: ["cash"] });
    expect(d.products).toEqual([{ id: "y", image: photo, name: "", price: "" }]);
    expect(cleanDraft("x")).toEqual(EMPTY_DRAFT);
  });
  it("counts what he sells as something entered", () => {
    expect(hasDraft(EMPTY_DRAFT)).toBe(false);
    expect(hasDraft({ ...EMPTY_DRAFT, kinds: ["shoes"] })).toBe(true);
    expect(hasDraft({ ...EMPTY_DRAFT, sells: "شموع" })).toBe(true);
  });
  it("needs a name and a price for a product", () => {
    expect(productReady(full.products[0])).toBe(true);
    expect(productReady({ ...full.products[0], price: "0" })).toBe(false);
    expect(productReady({ ...full.products[0], name: " " })).toBe(false);
  });
  it("fills the setup and ticks only what was given", () => {
    const s = draftIntoSetup(setup, full, true);
    expect(s).toMatchObject({ name: full.name, slug: full.slug, color: full.color, description: full.about, pays: ["cliq", "cash"] });
    expect(s.done).toEqual([true, false, true, false, false, false]);
    /* another store took the link meanwhile */
    const lost = draftIntoSetup(setup, full, false);
    expect(lost.slug).toBe("");
    expect(lost.done[2]).toBe(false);
  });
});

describe("what he sells", () => {
  it("has a name and at least three products of ours for each kind", () => {
    expect(KINDS.map((k) => k.id).sort()).toEqual([...KIND_IDS].sort());
    for (const k of KIND_IDS) {
      const l = samplesFor([k]);
      expect(l.length).toBeGreaterThanOrEqual(3);
      expect(l.every((s) => s.kind === k)).toBe(true);
    }
  });
  it("mixes the kinds he picked in turn, or all of them", () => {
    expect(samplesFor(["perfume", "accessories"]).slice(0, 2).map((s) => s.kind)).toEqual(["perfume", "accessories"]);
    expect(new Set(samplesFor([]).slice(0, 4).map((s) => s.kind)).size).toBe(4);
  });
  it("names a product's category: ours by its kind, his own photo's only when he sells one thing", () => {
    expect(sampleOf("rose")?.kind).toBe("perfume");
    expect(kindOf("rose", full, "ar")).toBe("عطور");
    expect(kindOf("own-1", full, "ar")).toBe("");
    expect(kindOf("own-1", { ...full, sells: "" }, "en")).toBe("Perfumes");
    expect(kindOf("own-1", { ...full, kinds: [] }, "ar")).toBe("شموع");
  });
});
