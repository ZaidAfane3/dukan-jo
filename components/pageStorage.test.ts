/* What a page notes in the browser beside the store (pageStorage.ts): the tour has its own copy of it all, and what
   is really the visitor's stays as it was. That no page goes round it: store/onlyHere.test.ts */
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
beforeEach(() => {
  vi.resetModules();
  real = { local: new FakeStorage(), tab: new FakeStorage() };
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("localStorage", real.local);
  vi.stubGlobal("sessionStorage", real.tab);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: real.local, sessionStorage: real.tab, location: { pathname: "/dashboard", search: "", hash: "" } }));
});

describe("a page's notes", () => {
  it("in the tour they are the tour's: his own are neither shown nor changed", async () => {
    real.local.setItem("bastah-basket:x", "his");
    real.tab.setItem("seen-tickets", "his");
    const { pageLocal, pageTab } = await import("./pageStorage");
    const { startDemo, installDemoIfActive } = await import("./tourStart");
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

/** This page as the tab opens it, with what the browser and the tab hold already */
async function opened(address = "/dashboard") {
  vi.resetModules();
  const at = new URL(address, "https://x.test");
  Object.assign(window, { location: at, history: { replaceState: () => {} } });
  const sandbox = await import("./demoSandbox");
  const start = await import("./tourStart");
  start.installDemoIfActive();
  sandbox.installAccounts();
  return { ...sandbox, ...start, ...(await import("./pageStorage")), memory: await import("./store/memory") };
}
const all = (s: FakeStorage) => Object.fromEntries(s.kept);

describe("the tour", () => {
  it("a merchant's browser is byte for byte the same after it, and nothing was sent", async () => {
    const asked = vi.fn();
    vi.stubGlobal("fetch", asked);
    for (const [k, v] of [["bastah-account", "a@x.com"], ["bastah-unsent:a@x.com", "work"], ["bastah-ticket-drafts:a@x.com", "[]"], ["bastah-basket:x", "his"], ["bastah-guest-store", '{"values":{"seen-goal":"7"}}']]) real.local.setItem(k, v);
    for (const [k, v] of [["seen-notifications", "[1]"], ["seen-account-profile", "{}"]]) real.tab.setItem(k, v);
    const [local, tab] = [all(real.local), all(real.tab)];
    (await opened()).startDemo("en");
    const t = await opened();
    expect(t.signedInAs()).toBeNull();
    expect(await t.memory.ready("goal")).toBe(true);
    const goal = t.memory.kindNow("goal")!;
    expect((await t.memory.change("goal", goal, { amount: goal.amount + 1 })).result).toBe("ok");
    for (const s of [t.pageLocal, t.pageTab]) for (const k of ["seen-notifications", "seen-account-profile", "bastah-basket:x"]) s.setItem(k, "tour");
    t.pageTab.removeItem("seen-notifications");
    expect(all(real.local)).toEqual(local);
    t.endDemo("https://x.test/");
    /* its page is still closing */
    t.pageTab.setItem("seen-notifications", "late");
    expect([all(real.local), all(real.tab)]).toEqual([local, tab]);
    expect((await opened()).signedInAs()).toBe("a@x.com");
    expect(asked).not.toHaveBeenCalled();
  });

  it("opened again it goes on as he left it; in another language, or from an older version, it is written again", async () => {
    (await opened()).startDemo("en");
    const goal = async () => (await opened()).hereValue("seen-goal");
    const first = await goal();
    expect((await opened()).setHereValues({ "seen-goal": "123" })).toBe(true);
    expect(await goal()).toBe("123");
    (await opened()).reseedDemo("ar");
    expect(await goal()).toBe(first);
    const { DEMO_SEED_VERSION } = await import("./demoSandbox");
    for (const old of [{ local: { "seen-goal": "9" }, session: {}, v: DEMO_SEED_VERSION - 1 }, { local: { "seen-goal": "9" }, session: {}, v: DEMO_SEED_VERSION }, "broken"]) {
      real.tab.setItem("bastah-demo-data", JSON.stringify(old));
      expect(await goal()).toBe(first);
    }
  });

  it("a link to a new tab carries it as it is now, for five minutes; a code nobody left starts none", async () => {
    (await opened()).startDemo("en");
    const t = await opened();
    t.setHereValues({ "seen-goal": "123" });
    const to = t.carryTour("/store?now=1");
    expect(to).toMatch(/^\/store\?now=1&tour=[a-z0-9]+$/);
    const newTab = async (address: string) => {
      real.tab = new FakeStorage();
      vi.stubGlobal("sessionStorage", real.tab);
      return (await opened(address)).hereValue("seen-goal");
    };
    expect(await newTab(to)).toBe("123");
    expect(await newTab("/store?now=1&tour=abcdefgh12")).toBeNull();
    vi.useFakeTimers({ now: Date.now() + 5 * 60_000 + 1 });
    expect(await newTab(to)).toBeNull();
    vi.useRealTimers();
  });

  it("another store's page opened in its tab keeps its visitor's basket in the browser itself", async () => {
    (await opened()).startDemo("en");
    vi.resetModules();
    /* (Boot.tsx starts no tour there) */
    const { pageLocal } = await import("./pageStorage");
    pageLocal.setItem("bastah-basket:x", "visitor");
    expect(real.local.kept.get("bastah-basket:x")).toBe("visitor");
  });
});
