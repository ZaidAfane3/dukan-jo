/* A rename or delete from his categories window reaches every page holding a copy in memory (categoryChanges.ts): the
   pages of this tab once, straight away, and the pages of another tab keeping the same store (another BroadcastChannel
   here) once; never a tab keeping another store (another account, nobody signed in, the tour); and the pages hearing it
   never write this browser's storage. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* who this tab goes by (demoSandbox.ts): the tour, or the account signed in */
const who = vi.hoisted(() => ({ tour: false, account: "a@x.com" as string | null }));
vi.mock("./demoSandbox", () => ({ demoActive: () => who.tour, signedInAs: () => who.account }));

/* a stand-in for the browser's storage, with the browser's Storage prototype (the pages write through it) */
const kept = new Map<string, string>();
class FakeStorage {
  getItem(k: string) {
    return kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    kept.set(k, String(v));
  }
  removeItem(k: string) {
    kept.delete(k);
  }
  clear() {
    kept.clear();
  }
}
Object.assign(globalThis, { Storage: FakeStorage, localStorage: new FakeStorage() });

const { announceCategoryRenames, onCategoryRenames, scopeNow, withRenamedCategories } = await import("./categoryChanges");
const { designWithCategoryRenames } = await import("./storefront/categoryLinks");
type CategoryRenames = import("./storefront/categories").CategoryRenames;

const NAME = "seen-category-renames";
const wait = () => new Promise((ok) => setTimeout(ok, 50));
const stops: (() => void)[] = [];
beforeEach(() => {
  who.tour = false;
  who.account = "a@x.com";
  kept.clear();
});
afterEach(() => {
  while (stops.length) stops.pop()?.();
});
/* another tab of this browser */
const otherTab = () => {
  const other = new BroadcastChannel(NAME);
  const there: unknown[] = [];
  other.onmessage = (e) => there.push(e.data);
  stops.push(() => other.close());
  return { other, there };
};

describe("category renames for the copies in memory", () => {
  it("a page of this tab hears each change once, and another tab hears it once, named with the store it was made in", async () => {
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const { there } = otherTab();
    announceCategoryRenames(new Map([["women", "Ladies"], ["kids", null]]));
    await wait();
    expect(heard.length).toBe(1);
    expect([...heard[0]]).toEqual([["women", "Ladies"], ["kids", null]]);
    expect(there).toEqual([{ scope: "acct:a@x.com", renames: [["women", "Ladies"], ["kids", null]] }]);
  });

  it("a change made in another tab of the same store reaches the pages here once; anything else is left alone", async () => {
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const { other } = otherTab();
    other.postMessage({ scope: "acct:a@x.com", renames: [["offers", "Sale"]] });
    for (const junk of [null, "x", [], [["a", "b"]], { scope: "acct:a@x.com" }, { scope: "acct:a@x.com", renames: [["a"]] }, { scope: "acct:a@x.com", renames: [[1, "b"]] }, { renames: [["a", "b"]] }]) other.postMessage(junk);
    await wait();
    expect(heard.map((r) => [...r])).toEqual([[["offers", "Sale"]]]);
  });

  it("with no page of this tab listening, another tab still hears it; nothing is said for no change", async () => {
    const { there } = otherTab();
    announceCategoryRenames(new Map());
    announceCategoryRenames(new Map([["men", "Gents"]]));
    await wait();
    expect(there).toEqual([{ scope: "acct:a@x.com", renames: [["men", "Gents"]] }]);
  });

  it("a tab keeping another store never takes it: another account, nobody signed in", async () => {
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const { other } = otherTab();
    other.postMessage({ scope: "acct:b@x.com", renames: [["women", "Ladies"]] });
    other.postMessage({ scope: "guest", renames: [["women", "Ladies"]] });
    await wait();
    expect(heard).toEqual([]);
    who.account = null;
    expect(scopeNow()).toBe("guest");
    other.postMessage({ scope: "guest", renames: [["kids", null]] });
    other.postMessage({ scope: "acct:a@x.com", renames: [["women", "Ladies"]] });
    await wait();
    expect(heard.map((r) => [...r])).toEqual([[["kids", null]]]);
  });

  it("the tour: a change made in it stays in its tab (its pages still hear it), and it hears no other tab", async () => {
    who.tour = true;
    expect(scopeNow()).toBe(null);
    const heard: CategoryRenames[] = [];
    stops.push(onCategoryRenames((r) => heard.push(r)));
    const { other, there } = otherTab();
    announceCategoryRenames(new Map([["عطور", "Perfumes"]]));
    other.postMessage({ scope: "acct:a@x.com", renames: [["women", "Ladies"]] });
    other.postMessage({ scope: "guest", renames: [["women", "Ladies"]] });
    await wait();
    expect(there).toEqual([]);
    expect(heard.map((r) => [...r])).toEqual([[["عطور", "Perfumes"]]]);
  });

  it("a page hearing it never writes the browser's storage, here or from another tab; storage works again after", async () => {
    kept.set("seen-ig-draft", "newer");
    stops.push(onCategoryRenames(() => {
      localStorage.setItem("seen-ig-draft", "older");
      localStorage.removeItem("seen-ig-draft");
      localStorage.clear();
      expect(localStorage.getItem("seen-ig-draft")).toBe("newer");
    }));
    announceCategoryRenames(new Map([["women", "Ladies"]]));
    const { other } = otherTab();
    other.postMessage({ scope: "acct:a@x.com", renames: [["men", "Gents"]] });
    await wait();
    expect(kept.get("seen-ig-draft")).toBe("newer");
    localStorage.setItem("seen-ig-draft", "saved by hand");
    expect(kept.get("seen-ig-draft")).toBe("saved by hand");
  });

  it("an open form's copy and the copy it compares with both take the renames: no unsaved change from them alone; what he typed stays", () => {
    const r: CategoryRenames = new Map([["women", "Ladies"], ["kids", null]]);
    /* a discount on categories as opened (its saved discount in base) and as he is editing it */
    const opened = { code: "SALE10", cats: ["Women", "Kids"], base: { id: "d1", cats: ["Women", "Kids"] } };
    const editing = { ...opened, code: "SALE20" };
    const rename = <T extends { cats: string[]; base: { cats: string[] } }>(x: T): T => {
      const n = withRenamedCategories(x, "cats", r);
      const base = withRenamedCategories(x.base, "cats", r);
      return base === x.base ? n : { ...n, base };
    };
    const a = rename(opened);
    const b = rename(editing);
    expect(b).toEqual({ code: "SALE20", cats: ["Ladies"], base: { id: "d1", cats: ["Ladies"] } });
    expect(JSON.stringify({ ...b, code: a.code })).toBe(JSON.stringify(a));
    /* nothing of it renamed: the same record, so nothing is drawn again */
    const p = { name: "Oud", categories: ["Men"] };
    expect(withRenamedCategories(p, "categories", r)).toBe(p);
    expect(withRenamedCategories({ name: "No list" } as { name: string; categories?: string[] }, "categories", r)).toEqual({ name: "No list" });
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
