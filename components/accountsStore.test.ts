/* The session ends or changes while a tab stays open (accounts.ts), and what that tab may still save: signing in, or going
   on without an account, loads no page, so nothing left from the session before may hold the next change back. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ME = { email: "sara@example.test", name: "Sara", phone: "+962790001111" };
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
}
let local: FakeStorage;
let session: boolean;
let changed: string[];
let went: string[];
const settle = () => new Promise((r) => setTimeout(r, 20));

async function tab(path: string) {
  vi.resetModules();
  const tabs = new FakeStorage();
  vi.stubGlobal("Storage", FakeStorage);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", tabs);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: local, sessionStorage: tabs, location: { pathname: path, search: "", hash: "", protocol: "https:", replace: (x: string) => void went.push(x), reload: () => void went.push("reload") }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => undefined }));
  vi.stubGlobal("navigator", { cookieEnabled: false });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "", documentElement: { lang: "en" } }));
  (await import("./demoSandbox")).installAccounts();
  const [accounts, memory, sending] = [await import("./accounts"), await import("./store/memory"), await import("./session")];
  await accounts.syncOnOpen();
  return { ...accounts, ...memory, ...sending };
}
beforeEach(() => {
  local = new FakeStorage();
  local.setItem("bastah-account", ME.email);
  [session, changed, went] = [true, [], []];
  vi.stubGlobal("fetch", async (path: string, o?: { method?: string; body?: string }) => {
    const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
    if (path === "/api/auth/login") return (session = true), json(200, { result: "ok", account: ME });
    if (path === "/api/auth/logout") return (session = false), json(200, { result: "ok" });
    if (!session) return json(401, { result: "none" });
    if (path === "/api/auth/me") return json(200, { result: "ok", account: ME });
    if (path.startsWith("/api/store/change/")) {
      changed.push(o?.body ?? "");
      return json(200, { result: "ok", rev: 2, now: Date.now(), versions: { goal: { from: "", to: "b" } }, values: { goal: { amount: 5 } }, items: {} });
    }
    const of = new URLSearchParams(path.split("?")[1]).get("of")?.split(",") ?? [];
    return json(200, { result: "ok", rev: 1, data: {}, versions: {}, values: { ...(of.includes("goal") ? { goal: { amount: 0 } } : {}), ...(of.includes("products") ? { products: [] } : {}) }, same: [] });
  });
});
const press = (t: Awaited<ReturnType<typeof tab>>) => t.change("goal", { amount: 0 }, { amount: 5 });

describe("after the session ended with the page still open", () => {
  /* on the sign-in page itself nothing is loaded again */
  const ended = async () => {
    const t = await tab("/signup");
    session = false;
    await t.reload(["goal"]);
    await settle();
    expect(t.stopped()).toBe(true);
    expect(await press(t)).toEqual({ result: "refused" });
    expect([changed, went]).toEqual([[], []]);
    return t;
  };

  it("signed in again: the next change is sent", async () => {
    const t = await ended();
    expect(await t.logIn(ME.email, "x")).toBe("ok");
    expect((await press(t)).result).toBe("ok");
    expect(changed).toHaveLength(1);
  });

  it("without an account (the guest button logs out first): the next change is kept in this browser", async () => {
    const t = await ended();
    await t.logOut();
    expect((await press(t)).result).toBe("ok");
    expect([local.getItem("seen-goal"), changed]).toEqual(["5", []]);
  });
});

it("a refused read, and the session is his all the same: the tab goes on, and what could not be read is asked again", async () => {
  const t = await tab("/dashboard");
  await t.ready("goal");
  const asked = vi.mocked(fetch);
  let once = true;
  vi.stubGlobal("fetch", async (path: string, o?: object) => (path.startsWith("/api/store/kinds") && once ? ((once = false), new Response("{}", { status: 401 })) : asked(path, o)));
  expect(await t.ready("products")).toBe(false);
  await settle();
  expect([t.stopped(), t.kindNow("products")]).toEqual([false, []]);
  expect((await press(t)).result).toBe("ok");
  expect(went).toEqual([]);
});
