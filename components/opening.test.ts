/* What a dashboard page needs is asked for with the check of the session (opening.ts), and its own code takes that answer
   (firstAnswers.ts): once, for the same account only, and never in a tab that may not have it. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const SARA = "sara@example.test";
class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key = (i: number) => [...this.kept.keys()][i] ?? null;
  getItem = (k: string) => this.kept.get(k) ?? null;
  setItem = (k: string, v: string) => void this.kept.set(k, String(v));
  removeItem = (k: string) => void this.kept.delete(k);
}
let local: FakeStorage;
let asked: string[];
let account: string;
/* the session's check waits for this */
let checked: () => void;

async function open(path: string, before?: (call: typeof import("./merchantApi").merchantCall) => void) {
  vi.resetModules();
  const tabs = new FakeStorage();
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", tabs);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tabs, location: { pathname: path, search: "", hash: "", protocol: "https:", replace: () => {}, reload: () => {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined }));
  vi.stubGlobal("navigator", { cookieEnabled: false });
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "en" } }));
  const sandbox = await import("./demoSandbox");
  sandbox.installAccounts();
  const page = { ...(await import("./merchantApi")), ...(await import("./store/memory")), ...sandbox, ...(await import("./session")) };
  before?.(page.merchantCall);
  const done = (await import("./accounts")).syncOnOpen();
  await new Promise((r) => setTimeout(r, 10));
  return { ...page, done };
}
beforeEach(() => {
  local = new FakeStorage();
  local.setItem("bastah-account", SARA);
  [asked, account] = [[], SARA];
  const wait = new Promise<void>((r) => (checked = r));
  vi.stubGlobal("fetch", async (path: string, o?: { headers?: Record<string, string> }) => {
    asked.push(path);
    const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
    if (path === "/api/auth/me") return await wait, json(200, { result: "ok", account: { email: account, name: "Sara", phone: "" } });
    if (decodeURIComponent(o?.headers?.["X-Dukkan-Account"] ?? account) !== account) return json(409, { result: "other-account" });
    if (path.startsWith("/api/store/kinds")) return json(200, { result: "ok", rev: 1, versions: {}, values: { goal: { amount: 7 }, products: [] }, same: [] });
    return json(200, { result: "ok", n: asked.filter((x) => x === path).length });
  });
});

describe("a dashboard page opens", () => {
  it("asks for all it needs beside the session's check, not after it", async () => {
    const t = await open("/dashboard");
    expect(asked).toContain("/api/auth/me");
    expect(asked.filter((x) => x.startsWith("/api/store/kinds")).map((x) => ["goal", "setup", "orders", "products", "themes", "pages"].every((k) => x.includes(k)))).toEqual([true]);
    expect(asked).toEqual(expect.arrayContaining(["/api/orders?all=1", "/api/visits", "/api/abandoned-carts?range=2"]));
    expect(t.kindNow("goal")).toEqual({ amount: 7 });
    checked();
    await t.done;
  });
  it("the page's own ask takes the early answer, and the next one asks again", async () => {
    const t = await open("/dashboard");
    expect((await t.merchantCall("/api/visits", "GET"))?.data.n).toBe(1);
    expect(asked.filter((x) => x === "/api/visits")).toHaveLength(1);
    expect((await t.merchantCall("/api/visits", "GET"))?.data.n).toBe(2);
  });
  it("what the page asked for before the check is not asked again", async () => {
    let late: Promise<unknown> | undefined;
    const t = await open("/dashboard", (call) => (late = call("/api/visits", "GET")));
    await late;
    expect(asked.filter((x) => x === "/api/visits")).toHaveLength(1);
    expect(t.stopped()).toBe(false);
  });
  it("another account signed in meanwhile never gets it", async () => {
    const t = await open("/dashboard");
    account = "omar@example.test";
    t.signInAs(account);
    expect((await t.merchantCall("/api/visits", "GET"))?.data.n).toBe(2);
  });
  it("a tab whose browser is another account's by now is told nothing, and stops", async () => {
    account = "omar@example.test";
    const t = await open("/dashboard");
    expect(t.kindNow("goal")).toBeNull();
    expect(t.stopped()).toBe(true);
  });
  it("nobody signed in, and a page that is not in the list: nothing is asked early", async () => {
    await open("/wallet");
    expect(asked).toEqual(["/api/auth/me"]);
    asked = [];
    local.removeItem("bastah-account");
    await open("/dashboard");
    expect(asked).toEqual([]);
  });
});
