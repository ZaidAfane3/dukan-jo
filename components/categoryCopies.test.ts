/* Nothing keeps an old copy of his categories once his categories window renamed or deleted one (round 11, ROOT J):
   - every undo made before the change ends, in this tab and in another tab of the same store (an undo would put the old
     name back on a product or a discount): categoryChanges.ts + undo.ts dropAllUndos;
   - a page showing his list is told to read it again whenever it may have changed (productFields.tsx watchCategoryList);
   - the categories window open meanwhile goes on from the list as it is now, keeping what he typed
     (ProductCategories.tsx rebaseCategoryRows). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ tour: false, account: "a@x.com" as string | null }));
vi.mock("./demoSandbox", () => ({ demoActive: () => who.tour, signedInAs: () => who.account }));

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
/* a stand-in window: only the storage events matter here */
const win = new EventTarget();
Object.assign(globalThis, { Storage: FakeStorage, localStorage: new FakeStorage(), window: win });

const { announceCategoryRenames } = await import("./categoryChanges");
const { canUndo, offerUndo } = await import("./undo");
const { saveCategoryList, watchCategoryList } = await import("./productFields");
const { rebaseCategoryRows } = await import("./ProductCategories");
type CategoryItem = import("./storefront/categories").CategoryItem;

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

describe("undos end with a category change", () => {
  it("a rename or delete in this tab ends every undo kept (the product undo can't bring the old name back)", () => {
    let undone = false;
    offerUndo({ scope: "products", label: () => "x", undo: () => void (undone = true) });
    offerUndo({ scope: "discounts", label: () => "y", undo: () => void (undone = true) });
    expect(canUndo()).toBe(true);
    announceCategoryRenames(new Map([["women", "Ladies"]]));
    expect(canUndo()).toBe(false);
    expect(undone).toBe(false);
  });

  it("a rename or delete made in another tab of the same store ends this tab's undos; another store's does not", async () => {
    /* this tab listens (a page holding a copy is open) */
    stops.push(watchCategoryList(() => {}));
    const other = new BroadcastChannel("seen-category-renames");
    stops.push(() => other.close());
    offerUndo({ scope: "products", label: () => "x", undo: () => true });
    other.postMessage({ scope: "acct:b@x.com", renames: [["women", "Ladies"]] });
    await wait();
    expect(canUndo()).toBe(true);
    other.postMessage({ scope: "acct:a@x.com", renames: [["kids", null]] });
    await wait();
    expect(canUndo()).toBe(false);
  });

  it("no rename at all (only new categories): the undos stay", () => {
    offerUndo({ scope: "products", label: () => "x", undo: () => true });
    announceCategoryRenames(new Map());
    expect(canUndo()).toBe(true);
  });
});

describe("a page showing his list hears every change to it", () => {
  it("saved in this tab, saved in another tab (storage), renamed by the window; and no more once stopped", () => {
    let heard = 0;
    const stop = watchCategoryList(() => void heard++);
    saveCategoryList([{ id: "w", ar: "", en: "Women", made: true }]);
    expect(heard).toBe(1);
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-categories" }));
    expect(heard).toBe(2);
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-orders" }));
    expect(heard).toBe(2);
    announceCategoryRenames(new Map([["women", "Ladies"]]));
    expect(heard).toBe(3);
    stop();
    saveCategoryList([]);
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-categories" }));
    expect(heard).toBe(3);
  });
});

describe("the categories window open while the list changes elsewhere", () => {
  const start: CategoryItem[] = [
    { id: "w", ar: "نسائي", en: "Women", made: true },
    { id: "k", ar: "", en: "Kids", made: true },
    { id: "m", ar: "", en: "Men", made: true },
  ];
  const row = (c: CategoryItem) => ({ id: c.id, ar: c.ar, en: c.en, ...(c.made ? { made: true as const } : {}) });

  it("rows he did not touch take the list as it is now; his typing and his new rows stay; a deleted one is not offered back", () => {
    /* another tab renamed Women -> Ladies, deleted Kids and Men, and made Sale */
    const fresh: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }, { id: "s", ar: "", en: "Sale", made: true }];
    const rows = [
      row(start[0]),
      /* he marked Kids to go: it went already, so no "Keep it" */
      { ...row(start[1]), gone: true },
      /* he typed a new name for Men: kept as he typed it */
      { ...row(start[2]), en: "Gents" },
      /* a row he added here */
      { id: "n1", ar: "", en: "Shoes", made: true as const },
    ];
    expect(rebaseCategoryRows(rows, start, fresh)).toEqual([
      { id: "w", ar: "نسائي", en: "Ladies", made: true },
      { id: "s", ar: "", en: "Sale", made: true },
      { id: "m", ar: "", en: "Gents", made: true },
      { id: "n1", ar: "", en: "Shoes", made: true },
    ]);
  });

  it("a row he renamed keeps his name even when the other tab renamed it too", () => {
    const fresh: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }, start[1], start[2]];
    const rows = [{ ...row(start[0]), en: "Womenswear" }, row(start[1]), row(start[2])];
    expect(rebaseCategoryRows(rows, start, fresh).map((r) => r.en)).toEqual(["Womenswear", "Kids", "Men"]);
  });
});
