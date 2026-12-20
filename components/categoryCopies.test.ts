/* Nothing keeps an old copy of his categories once his categories window renamed or deleted one (round 11, ROOT J):
   - every undo made before the change ends, in this tab and in another tab of the same store (an undo would put the old
     name back on a product or a discount): categoryChanges.ts + undo.ts dropAllUndos;
   - a page showing his list is told to read it again whenever it may have changed (productFields.tsx watchCategoryList);
   - the categories window open meanwhile goes on from the list as it is now, keeping what he typed
     (ProductCategories.tsx rebaseCategoryRows).
   Round 12: signed in, the browser keeps each key with the account in front ("acct:<email>:seen-categories"), so another
   tab's change names it so; every page hears it through demoSandbox.ts storageEventIs. These tests run signed in, with
   the real account storage (installAccounts) and the keys as the browser really keeps them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* nothing is sent to a server here */
vi.mock("./serverSync", async (orig) => ({ ...(await orig<typeof import("./serverSync")>()), queueSave: () => {}, storageFull: () => {} }));

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
  clear() {
    this.kept.clear();
  }
}
const local = new FakeStorage();
/* a stand-in window: its storage and the storage events */
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage() });
Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, window: win });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

const { installAccounts, signInAs, storageEventKey } = await import("./demoSandbox");
installAccounts();
const { announceCategoryRenames } = await import("./categoryChanges");
const { canUndo, offerUndo } = await import("./undo");
const { saveCategoryList, watchCategoryList } = await import("./productFields");
const { rebaseCategoryRows } = await import("./ProductCategories");
type CategoryItem = import("./storefront/categories").CategoryItem;

const wait = () => new Promise((ok) => setTimeout(ok, 50));
const stops: (() => void)[] = [];
/* another tab's change, as the browser tells this tab: the key as kept, with the storage it is in */
const otherTab = (key: string | null) => Object.assign(new Event("storage"), { key, storageArea: local });
beforeEach(() => {
  signInAs(ME);
  local.clear();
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
    /* kept under his account, as the browser really keeps it */
    expect(local.kept.has(`acct:${ME}:seen-categories`)).toBe(true);
    /* another tab added a category only (no rename): its event names the key with the account in front */
    win.dispatchEvent(otherTab(`acct:${ME}:seen-categories`));
    expect(heard).toBe(2);
    win.dispatchEvent(otherTab(`acct:${ME}:seen-orders`));
    /* another account's list, and the plain key nobody signed in keeps, are not his */
    win.dispatchEvent(otherTab("acct:b@x.com:seen-categories"));
    win.dispatchEvent(otherTab("seen-categories"));
    expect(heard).toBe(2);
    /* the storage cleared in another tab */
    win.dispatchEvent(otherTab(null));
    expect(heard).toBe(3);
    announceCategoryRenames(new Map([["women", "Ladies"]]));
    expect(heard).toBe(4);
    stop();
    saveCategoryList([]);
    win.dispatchEvent(otherTab(`acct:${ME}:seen-categories`));
    expect(heard).toBe(4);
  });
});

describe("every page hears another tab's change by the key's own name (storageEventKey)", () => {
  it("signed in: his account's keys by their names; another account's, the plain ones and cleared: none", () => {
    expect(storageEventKey(otherTab(`acct:${ME}:seen-products`))).toBe("seen-products");
    expect(storageEventKey(otherTab(`acct:${ME}:seen-maintenance`))).toBe("seen-maintenance");
    expect(storageEventKey(otherTab("acct:b@x.com:seen-products"))).toBe(null);
    expect(storageEventKey(otherTab("seen-products"))).toBe(null);
    expect(storageEventKey(otherTab(null))).toBe(null);
    /* the keys every account shares are kept with no account in front */
    expect(storageEventKey(otherTab("bastah-account"))).toBe("bastah-account");
  });

  it("an event this tab sends itself (serverSync showAgain: no storage named) already uses the pages' names", () => {
    expect(storageEventKey(Object.assign(new Event("storage"), { key: "seen-products" }))).toBe("seen-products");
    expect(storageEventKey(new Event("storage"))).toBe(null);
  });

  it("nobody signed in: the plain keys; an account's keys are not this tab's", () => {
    signInAs(null);
    expect(storageEventKey(otherTab("seen-products"))).toBe("seen-products");
    expect(storageEventKey(otherTab(`acct:${ME}:seen-products`))).toBe(null);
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

  it("field by field: his new English name stays, the other tab's new Arabic name and main category come in", () => {
    const fresh: CategoryItem[] = [{ id: "w", ar: "نسائيات", en: "Women", made: true }, { ...start[1], main: "w" }, start[2]];
    const rows = [{ ...row(start[0]), en: "Womenswear" }, row(start[1]), row(start[2])];
    const out = rebaseCategoryRows(rows, start, fresh);
    expect(out[0]).toEqual({ id: "w", ar: "نسائيات", en: "Womenswear", made: true });
    expect(out[1]).toEqual({ id: "k", ar: "", en: "Kids", main: "w", made: true });
  });

  it("a row he marked to go and then kept (\"Keep it\") is not a change: the other tab's rename and delete stand", () => {
    /* another tab renamed Women -> Ladies and deleted Kids */
    const fresh: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }, start[2]];
    /* an older window put gone: false on a kept row: still no change of its own */
    const rows = [{ ...row(start[0]), gone: false }, { ...row(start[1]), gone: false }, row(start[2])];
    expect(rebaseCategoryRows(rows, start, fresh)).toEqual([{ id: "w", ar: "نسائي", en: "Ladies", made: true }, row(start[2])]);
  });

  it("his delete mark stays on a row another tab renamed, with its new name", () => {
    const fresh: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }, start[1], start[2]];
    const rows = [{ ...row(start[0]), gone: true }, row(start[1]), row(start[2])];
    expect(rebaseCategoryRows(rows, start, fresh)[0]).toEqual({ id: "w", ar: "نسائي", en: "Ladies", made: true, gone: true });
  });
});
