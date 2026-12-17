/* A rename or delete from his categories window reaches every page holding a copy in memory (categoryChanges.ts): the
   pages of this tab once, straight away, and the pages of another tab (another BroadcastChannel here) once. */
import { afterEach, describe, expect, it } from "vitest";
import { announceCategoryRenames, onCategoryRenames } from "./categoryChanges";
import { designWithCategoryRenames } from "./storefront/categoryLinks";
import type { CategoryRenames } from "./storefront/categories";

const NAME = "seen-category-renames";
const wait = () => new Promise((ok) => setTimeout(ok, 50));
const stops: (() => void)[] = [];
afterEach(() => {
  while (stops.length) stops.pop()?.();
});

describe("category renames for the copies in memory", () => {
  it("a page of this tab hears each change once, and another tab hears it once", async () => {
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const other = new BroadcastChannel(NAME);
    const there: unknown[] = [];
    other.onmessage = (e) => there.push(e.data);
    stops.push(() => other.close());
    announceCategoryRenames(new Map([["women", "Ladies"], ["kids", null]]));
    await wait();
    expect(heard.length).toBe(1);
    expect([...heard[0]]).toEqual([["women", "Ladies"], ["kids", null]]);
    expect(there).toEqual([[["women", "Ladies"], ["kids", null]]]);
  });

  it("a change made in another tab reaches the pages here once; anything else is left alone", async () => {
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const other = new BroadcastChannel(NAME);
    stops.push(() => other.close());
    other.postMessage([["offers", "Sale"]]);
    for (const junk of [null, "x", [], [["a"]], [[1, "b"]], [["a", 5]]]) other.postMessage(junk);
    await wait();
    expect(heard.map((r) => [...r])).toEqual([[["offers", "Sale"]]]);
  });

  it("with no page of this tab listening, another tab still hears it; nothing is said for no change", async () => {
    const other = new BroadcastChannel(NAME);
    const there: unknown[] = [];
    other.onmessage = (e) => there.push(e.data);
    stops.push(() => other.close());
    announceCategoryRenames(new Map());
    announceCategoryRenames(new Map([["men", "Gents"]]));
    await wait();
    expect(there).toEqual([[["men", "Gents"]]]);
  });

  it("the designer's draft takes a swap once: his typed words stay, the two names trade places", () => {
    const draft = {
      config: { sections: [{ kind: "products", title: { en: "Typed just now", ar: "" }, categories: ["Women"], link: "cat:Men" }] },
      identity: { name: "My store" },
      pages: [{ id: 1, blocks: [{ link: "cat:Women" }] }],
    };
    const swap: CategoryRenames = new Map([["women", "Men"], ["men", "Women"]]);
    const out = designWithCategoryRenames(draft, swap);
    expect(out.config.sections[0]).toEqual({ kind: "products", title: { en: "Typed just now", ar: "" }, categories: ["Men"], link: "cat:Women" });
    expect(out.pages[0].blocks[0].link).toBe("cat:Men");
    expect(out.identity).toEqual({ name: "My store" });
  });
});
