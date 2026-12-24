/* The words of a store's form kept in the tab (keptWords.ts): brought back to who wrote them, and to nobody else */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Words = typeof import("./keptWords");
type Account = typeof import("./ShopperAccount");
const tab = new Map<string, string>();
let w: Words;
/* the page opened again (a reload): the tab's storage stays, what the page knew does not */
const open = async () => {
  vi.resetModules();
  w = await import("./keptWords");
};
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

beforeEach(async () => {
  tab.clear();
  vi.stubGlobal("sessionStorage", {
    get length() { return tab.size; },
    key: (i: number) => [...tab.keys()][i] ?? null,
    getItem: (k: string) => tab.get(k) ?? null,
    setItem: (k: string, v: string) => void tab.set(k, v),
    removeItem: (k: string) => void tab.delete(k),
  });
  await open();
});

describe("who gets the words back", () => {
  it("a guest, after a reload, before and after the server said nobody is signed in", async () => {
    w.wordsOwner("");
    w.keepWords("contact:rose", { message: "hi" });
    await open();
    expect(w.keptWords("contact:rose")).toEqual({ message: "hi" });
    w.wordsOwner("");
    expect(w.keptWords("contact:rose")).toEqual({ message: "hi" });
    expect(w.keptWords("contact:other")).toBeNull();
  });
  it("a signed-in customer only once he is known to be the same one", async () => {
    w.wordsOwner("sara");
    w.keepWords("return:rose:1042", { note: "small" });
    await open();
    expect(w.keptWords("return:rose:1042")).toBeNull();
    w.wordsOwner("sara");
    expect(w.keptWords("return:rose:1042")).toEqual({ note: "small" });
  });
  it("a guest who signs in keeps his, and they are then his alone", async () => {
    w.wordsOwner("");
    w.keepWords("contact:rose", { message: "hi" });
    w.wordsOwner("sara");
    expect(w.keptWords("contact:rose")).toEqual({ message: "hi" });
    w.wordsOwner("omar");
    expect(tab.size).toBe(0);
  });
  it("words written before the server answered belong to who it says", () => {
    w.keepWords("contact:rose", { message: "hi" });
    w.wordsOwner("sara");
    expect(w.keptWords("contact:rose")).toEqual({ message: "hi" });
    w.wordsOwner("");
    expect(tab.size).toBe(0);
  });
});

describe("clearing", () => {
  it("another customer signed in, or the session over, also after a reload", async () => {
    for (const next of ["omar", ""]) {
      w.wordsOwner("sara");
      w.keepWords("contact:rose", { message: "hi" });
      await open();
      w.wordsOwner(next);
      expect(tab.size).toBe(0);
    }
  });
  it("sent: that form's words only, and nothing else of the tab is touched", () => {
    w.keepWords("contact:rose", 1);
    w.keepWords("return:rose:1042", 2);
    tab.set("bastah-coupon", "SAVE");
    w.dropWords("contact:rose");
    expect([w.keptWords("contact:rose"), w.keptWords("return:rose:1042")]).toEqual([null, 2]);
    w.forgetWords();
    expect([...tab.keys()]).toEqual(["bastah-coupon"]);
  });
  it("signing out clears them; a lost or busy answer does not", async () => {
    const a: Account = await import("./ShopperAccount");
    const server = (logout: Response | null, me: Response | null) => vi.stubGlobal("fetch", async (url: string) => {
      const r = url.endsWith("/logout") ? logout : me;
      if (!r) throw new TypeError("offline");
      return r;
    });
    server(null, answer(200, { signedIn: true, name: "Sara", account: "sara" }));
    await a.refreshShopper();
    w.keepWords("contact:rose", { message: "hi" });
    server(null, answer(500));
    await a.refreshShopper();
    server(null, null);
    expect(await a.signOutNow()).toBe(false);
    expect(w.keptWords("contact:rose")).toEqual({ message: "hi" });
    server(answer(200, { result: "ok" }), null);
    expect(await a.signOutNow()).toBe(true);
    expect(tab.size).toBe(0);
  });
  it("a tab without storage, or with something else in it, never breaks the form", () => {
    tab.set("bastah-words:contact:rose", "{oops");
    expect(w.keptWords("contact:rose")).toBeNull();
    vi.stubGlobal("sessionStorage", undefined);
    w.keepWords("contact:rose", 1);
    w.wordsOwner("sara");
    w.forgetWords();
    expect(w.keptWords("contact:rose")).toBeNull();
  });
});
