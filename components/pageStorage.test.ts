/* What a page notes in the browser beside the store (pageStorage.ts): the tour has its own copy, and no page goes round it */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
    this.kept.set(k, v);
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
  clear() {
    this.kept.clear();
  }
}
let real: { local: FakeStorage; tab: FakeStorage };
const PROTO = Object.getOwnPropertyDescriptors(FakeStorage.prototype);
beforeEach(() => {
  /* the tour changes the browser's own storage: each test starts with it as it was */
  Object.defineProperties(FakeStorage.prototype, PROTO);
  vi.resetModules();
  real = { local: new FakeStorage(), tab: new FakeStorage() };
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("localStorage", real.local);
  vi.stubGlobal("sessionStorage", real.tab);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: real.local, sessionStorage: real.tab, location: { pathname: "/dashboard", search: "", hash: "" } }));
});

describe("a page's notes", () => {
  it("in the tour they are the tour's: his own are neither shown nor changed", async () => {
    real.local.setItem("bastah-basket:x", "his");
    real.tab.setItem("seen-tickets", "his");
    const { pageLocal, pageTab } = await import("./pageStorage");
    const { startDemo, installDemoIfActive } = await import("./demoSandbox");
    const { dropKeys } = await import("./storefront/dropKeys");
    startDemo("en");
    installDemoIfActive();
    expect([pageLocal.getItem("bastah-basket:x"), pageTab.getItem("seen-tickets")]).not.toContain("his");
    pageLocal.setItem("bastah-basket:x", "tour");
    pageTab.setItem("seen-tickets", "tour");
    expect([pageLocal.getItem("bastah-basket:x"), pageTab.getItem("seen-tickets")]).toEqual(["tour", "tour"]);
    dropKeys(pageLocal, "bastah-basket:");
    expect(pageLocal.getItem("bastah-basket:x")).toBeNull();
    expect([real.local.kept.get("bastah-basket:x"), real.tab.kept.get("seen-tickets")]).toEqual(["his", "his"]);
  });

  it("storage turned off fails at the call, which the page catches, not as the page loads", async () => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("blocked"); } });
    const { pageLocal } = await import("./pageStorage");
    const { dropKeys } = await import("./storefront/dropKeys");
    expect(() => pageLocal.getItem("x")).toThrow("blocked");
    expect(() => dropKeys(pageLocal, "x")).not.toThrow();
  });
});

/* A key read by one and written by the other would show the tour what is really his: none of these names is used with the
   browser's storage itself */
it("the notes that have a tour's copy are read and written only through pageStorage", () => {
  const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|fixtures/i.test(f));
  const direct = files.flatMap((f) =>
    [...readFileSync(path.join(__dirname, f), "utf8").matchAll(/\b(?:local|session)Storage\.(?:get|set|remove)Item\(([^,)]+)/g)].map((m) => m[1].trim()),
  );
  expect(direct.length).toBeGreaterThan(0);
  expect(direct.filter((k) => /account-(profile|phone)|SIGNED_OUT_NOTE|TWO_STEP|FOLDS|PROOF_SEEN|LOCAL_SEEN|VIEW_KEY|PANEL_KEY|detailsStore|couponStore|attemptStore|draftKey|PROFILE_KEY/.test(k))).toEqual([]);
});
