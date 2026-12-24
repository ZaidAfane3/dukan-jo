/* One Bastah tab at a time (oneTab.ts): what a tab may still send as another one takes its place */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* what the tabs share: the cookies and the browser's storage */
let cookies: Map<string, string>;
let local: Map<string, string>;
const storage = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } });
class FakeDocument extends EventTarget {
  visibilityState = "visible";
  documentElement = { lang: "en" };
  get cookie() {
    return [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  set cookie(line: string) {
    const [pair, ...rest] = line.split("; ");
    const at = pair.indexOf("=");
    if (rest.includes("max-age=0")) cookies.delete(pair.slice(0, at));
    else cookies.set(pair.slice(0, at), pair.slice(at + 1));
  }
}
const server = vi.fn();

async function tab(path = "/dashboard") {
  vi.resetModules();
  const win = Object.assign(new EventTarget(), { localStorage: storage(local), sessionStorage: storage(new Map()), location: { pathname: path, search: "", hash: "", reload: vi.fn() }, setTimeout, clearTimeout });
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", win.localStorage);
  vi.stubGlobal("sessionStorage", win.sessionStorage);
  vi.stubGlobal("document", new FakeDocument());
  vi.stubGlobal("navigator", { cookieEnabled: true });
  const [{ signInAs }, session, one, memory] = [await import("./demoSandbox"), await import("./session"), await import("./oneTab"), await import("./store/memory")];
  signInAs("sara@example.test");
  one.decideTab();
  return { ...session, ...one, ...memory };
}
const lease = () => [...cookies].find(([k]) => k.startsWith("bastah-tab-")) ?? ["", ""];
beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  cookies = new Map();
  local = new Map();
  vi.stubGlobal("BroadcastChannel", undefined);
  server.mockReset();
  vi.stubGlobal("fetch", server);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("what a tab may send", () => {
  it("the active one may, a second one may not, and the store seen from beside it (/store) may", async () => {
    const first = await tab();
    expect([first.tabState(), first.maySend()]).toEqual(["active", true]);
    const second = await tab("/products");
    expect([second.tabState(), second.maySend()]).toEqual(["inactive", false]);
    const store = await tab("/store");
    expect([store.tabState(), store.maySend()]).toEqual(["off", true]);
  });

  it("its place taken while it slept: it stops at the next press, and keeps its work once without sending it", async () => {
    const t = await tab();
    const kept = vi.fn(() => t.maySend());
    t.onHandOver(kept);
    cookies.set(lease()[0], `another.${Date.now()}.0`);
    expect(t.maySend()).toBe(false);
    expect(t.tabState()).toBe("inactive");
    await vi.advanceTimersByTimeAsync(0);
    expect(kept.mock.results.map((r) => r.value)).toEqual([false]);
  });

  it("the same found by its own clock", async () => {
    const t = await tab();
    const kept = vi.fn(() => t.maySend());
    t.onHandOver(kept);
    cookies.set(lease()[0], `another.${Date.now()}.0`);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(t.tabState()).toBe("inactive");
    expect(kept.mock.results.map((r) => r.value)).toEqual([false]);
  });

  it("«Use here» with something typed that is not saved: the page goes on as it is, never loaded again", async () => {
    server.mockImplementation(async () => new Response("{}", { status: 503 }));
    const t = await tab();
    cookies.set(lease()[0], `another.${Date.now()}.0`);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(t.tabState()).toBe("inactive");
    const typed = (e: Event) => e.preventDefault();
    window.addEventListener("beforeunload", typed);
    const taken = t.takeThisTab();
    await vi.advanceTimersByTimeAsync(6_000);
    await taken;
    expect([t.tabState(), t.tabTaking(), t.maySend(), vi.mocked(window.location.reload).mock.calls.length]).toEqual(["active", false, true, 0]);
    /* nothing typed: it loads again */
    window.removeEventListener("beforeunload", typed);
    cookies.set(lease()[0], `another.${Date.now()}.0`);
    await vi.advanceTimersByTimeAsync(2_000);
    void t.takeThisTab();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  it("back from the designer this tab opened on a theme just put on: the page stays, so its Undo can be pressed", async () => {
    server.mockImplementation(async () => new Response("{}", { status: 503 }));
    const t = await tab();
    const { offerUndo, canUndo } = await import("./undo");
    offerUndo({ scope: "themes", label: () => "", undo: () => true });
    void t.stepAside();
    await vi.advanceTimersByTimeAsync(60_000);
    expect([t.tabState(), vi.mocked(window.location.reload).mock.calls.length, canUndo()]).toEqual(["active", 0, true]);
  });

  it("asked to hand over: the work is kept first, the change on its way is waited for, nothing new goes", async () => {
    const t = await tab();
    server.mockImplementation(async () => new Response(JSON.stringify({ result: "ok", rev: 1, values: { goal: { amount: 1 } }, versions: { goal: "a" }, same: [] }), { status: 200 }));
    await t.ready("goal");
    let answer = (_: Response) => {};
    server.mockImplementation(() => new Promise<Response>((r) => (answer = r)));
    const going = t.change("goal", { amount: 1 }, { amount: 2 });
    const kept = vi.fn(() => t.maySend());
    t.onHandOver(kept);
    void t.stepAside();
    expect(t.tabState()).toBe("inactive");
    expect(await t.change("goal", { amount: 1 }, { amount: 3 })).toEqual({ result: "refused" });
    await vi.advanceTimersByTimeAsync(500);
    /* its place is let go only once the answer is there */
    expect(lease()[1].endsWith(".1")).toBe(false);
    answer(new Response(JSON.stringify({ result: "ok", rev: 2, now: Date.now(), versions: { goal: { from: "a", to: "b" } }, values: { goal: { amount: 2 } }, items: {} }), { status: 200 }));
    expect((await going).result).toBe("ok");
    await vi.advanceTimersByTimeAsync(0);
    expect(lease()[1].endsWith(".1")).toBe(true);
    expect(t.kindNow("goal")).toEqual({ amount: 2 });
  });
});
