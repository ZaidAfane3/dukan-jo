/* A guest's store and the tour's made-up one (backend.ts local): changed by the same rules as a real one, kept in this
   browser (the tour's in this tab only), and nothing is ever sent. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const react = vi.hoisted(() => ({ stops: [] as (() => void)[] }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useSyncExternalStore: (listen: (f: () => void) => () => void, get: () => unknown) => {
    if (!react.stops.length) react.stops.push(listen(() => {}));
    return get();
  },
  useEffect: (f: () => void) => f(),
}));

const fetched: string[] = [];
const settle = () => new Promise((r) => setTimeout(r, 2));
let full = false;
let win: EventTarget & { localStorage: { kept: Map<string, string> }; sessionStorage: { kept: Map<string, string> } };

/** A browser just opened: the site's code read again, its storage empty or as given */
async function browser(o: { tour?: boolean; kept?: Record<string, string> } = {}) {
  vi.resetModules();
  /* the site changes how a browser's Storage works: each browser has its own */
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
      if (full) throw new Error("full");
      this.kept.set(k, String(v));
    }
    removeItem(k: string) {
      this.kept.delete(k);
    }
    clear() {
      this.kept.clear();
    }
  }
  const [local, session] = [new FakeStorage(), new FakeStorage()];
  Object.entries(o.kept ?? {}).forEach(([k, v]) => local.setItem(k, v));
  win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: session, location: new URL("https://x.test/dashboard") });
  Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: session, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("fetch", async (url: string) => (fetched.push(url), new Response("{}", { status: 200 })));
  const sandbox = await import("../demoSandbox");
  const { DEMO_SEED_VERSION } = await import("../demoData");
  if (o.tour) {
    session.setItem("bastah-demo", "1");
    session.setItem("bastah-demo-data", JSON.stringify({ local: { "seen-goal": "2500" }, session: {}, v: DEMO_SEED_VERSION }));
    sandbox.installDemoIfActive();
  } else sandbox.installAccounts();
  return { ...(await import("./memory")), ...sandbox };
}

beforeEach(() => {
  fetched.length = 0;
  full = false;
});
afterEach(() => {
  react.stops.splice(0).forEach((f) => f());
  expect(fetched).toEqual([]);
});

describe("a guest's store", () => {
  it("is read from this browser, changed there, and there at the next visit", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    expect(s.useKind("goal")).toEqual({ state: "ready", value: { amount: 70 }, going: null });
    expect(await s.change("goal", { amount: 70 }, { amount: 90 })).toEqual({ result: "ok" });
    expect(await s.change("qr", { logo: false, color: "ink" }, { logo: true, color: "brand" })).toEqual({ result: "ok" });
    const kept = Object.fromEntries(win.localStorage.kept);
    const later = await browser({ kept });
    await later.reload();
    expect(later.kindNow("goal")).toEqual({ amount: 90 });
    expect(later.kindNow("qr")).toEqual({ logo: true, color: "brand" });
  });

  it("changed in another tab since he saw it: not kept, and shown as it is now", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    await s.reload();
    win.localStorage.kept.set("seen-goal", "80");
    expect(await s.change("goal", { amount: 70 }, { amount: 90 })).toEqual({ result: "changed" });
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
    expect(win.localStorage.kept.get("seen-goal")).toBe("80");
  });

  it("another tab's change is read again when the browser tells of it", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    win.localStorage.kept.set("seen-goal", "80");
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-products", storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 70 });
    win.dispatchEvent(Object.assign(new Event("storage"), { key: "seen-goal", storageArea: win.localStorage }));
    await settle();
    expect(s.kindNow("goal")).toEqual({ amount: 80 });
  });

  it("no room in this browser: refused, and what it showed is taken off", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    s.useKind("goal");
    await settle();
    full = true;
    const job = s.change("goal", { amount: 70 }, { amount: 90 });
    expect(s.useKind("goal").going).toEqual({ amount: 90 });
    expect(await job).toEqual({ result: "refused" });
    expect(s.useKind("goal")).toEqual({ state: "ready", value: { amount: 70 }, going: null });
  });

  it("its first design closes it, kept in this browser", async () => {
    const s = await browser();
    s.closedByFirstDesign();
    expect(s.kindNow("pause")).toEqual({ on: true, ready: true });
    await s.reload();
    expect(s.kindNow("pause")).toEqual({ on: true, ready: true });
    expect(await s.change("pause", { on: true, ready: true }, { on: false, ready: true })).toEqual({ result: "ok" });
    expect(s.kindNow("pause")).toEqual({ on: false, ready: false });
  });

  it("is never carried to an account that signs in", async () => {
    const s = await browser({ kept: { "seen-goal": "70" } });
    await s.reload();
    await s.change("goal", { amount: 70 }, { amount: 90 });
    s.signInAs("a@x.com");
    expect(s.kindNow("goal")).toBeNull();
  });
});

describe("the tour", () => {
  it("shows its made-up store and changes it in this tab only", async () => {
    const s = await browser({ tour: true, kept: { "bastah-account": "a@x.com", "acct:a@x.com:seen-goal": "11", "seen-goal": "22" } });
    s.useKind("goal");
    await settle();
    expect(s.useKind("goal").value).toEqual({ amount: 2500 });
    expect(await s.change("goal", { amount: 2500 }, { amount: 3000 })).toEqual({ result: "ok" });
    expect(await s.change("pause", { on: false, ready: false }, { on: true, ready: false })).toEqual({ result: "ok" });
    await s.reload();
    expect(s.kindNow("goal")).toEqual({ amount: 3000 });
    expect(Object.fromEntries(win.localStorage.kept)).toEqual({ "bastah-account": "a@x.com", "acct:a@x.com:seen-goal": "11", "seen-goal": "22" });
    expect(JSON.parse(win.sessionStorage.kept.get("bastah-demo-data") ?? "{}").local["seen-goal"]).toBe("3000");
  });

  it("written again in another language: its changes go, here too", async () => {
    const s = await browser({ tour: true });
    s.useKind("goal");
    await settle();
    await s.change("goal", { amount: 2500 }, { amount: 3000 });
    s.reseedDemo("en");
    expect(s.useKind("goal").state).toBe("loading");
    await settle();
    const { goal } = await import("../demoData").then((d) => ({ goal: Number(d.demoSeed("en").local["seen-goal"]) }));
    expect(s.kindNow("goal")).toEqual({ amount: goal });
    expect(goal).not.toBe(3000);
  });
});

describe("the tour's language", () => {
  it("stays with its data, so a page opened again in it keeps what the visitor changed", async () => {
    const s = await browser();
    expect(s.tourLang()).toBeNull();
    s.startDemo("en");
    s.installDemoIfActive();
    expect(s.tourLang()).toBe("en");
    s.reseedDemo("ar");
    expect(s.tourLang()).toBe("ar");
    expect(JSON.parse(win.sessionStorage.kept.get("bastah-demo-data")!).lang).toBe("ar");
  });
});
