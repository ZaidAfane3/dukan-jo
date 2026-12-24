/* The extra history step of the leave guard (leaveStep.ts), on a small stand-in for the browser's history. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Entry = { state: Record<string, unknown> | null; url: string };
const B = "https://bastah.test";
let list: Entry[];
let at: number;
let step: typeof import("./leaveStep");
let guard: typeof import("./leaveGuard");

const abs = (url?: string | URL | null) => new URL(url ?? "", list[at].url).href;
const paths = () => list.map((e) => e.url.slice(B.length));
const push = (url: string, state: Record<string, unknown> | null = { __NA: true }) => window.history.pushState(state, "", url);

beforeEach(async () => {
  list = [{ state: { __NA: true }, url: `${B}/wallet` }, { state: { __NA: true, tree: 1 }, url: `${B}/settings` }];
  at = 1;
  const history = {
    get state() {
      return list[at].state;
    },
    get length() {
      return list.length;
    },
    pushState: (state: Entry["state"], _: string, url?: string) => {
      list = [...list.slice(0, at + 1), { state, url: abs(url) }];
      at++;
    },
    replaceState: (state: Entry["state"], _: string, url?: string) => void (list[at] = { state, url: abs(url) }),
  };
  vi.stubGlobal("window", { history, get location() { return new URL(list[at].url); } });
  vi.resetModules();
  guard = await import("./leaveGuard");
  step = await import("./leaveStep");
});
afterEach(() => vi.unstubAllGlobals());

describe("the extra step", () => {
  it("is added once, and keeps the router's state", () => {
    step.addLeaveStep();
    step.addLeaveStep();
    expect(paths()).toEqual(["/wallet", "/settings", "/settings"]);
    expect(list[2].state).toMatchObject({ __NA: true, tree: 1 });
    expect(step.onLeaveStep()).toBe(true);
  });

  it("a page opened from it takes its place: one Back returns to the form's page", () => {
    step.addLeaveStep();
    push("/reports", { ...list[at].state, tree: 2 });
    expect(paths()).toEqual(["/wallet", "/settings", "/reports"]);
    expect(list[at].state).toEqual({ __NA: true, tree: 2 });
    expect(step.onLeaveStep()).toBe(false);
    /* the next page comes after it as always */
    push("/orders");
    expect(paths()).toEqual(["/wallet", "/settings", "/reports", "/orders"]);
  });

  it("without it, a page opens as always", () => {
    step.addLeaveStep();
    at = 1;
    push("/reports");
    expect(paths()).toEqual(["/wallet", "/settings", "/reports"]);
    push("/orders", null);
    expect(paths()).toEqual(["/wallet", "/settings", "/reports", "/orders"]);
  });

  it("the page's own address changes stay steps, unless he said yes to leaving", () => {
    step.addLeaveStep();
    push("/settings?tab=2", list[at].state);
    expect(paths()).toEqual(["/wallet", "/settings", "/settings", "/settings?tab=2"]);
    at = 2;
    list.length = 3;
    guard.releaseLeave();
    push("/settings?tab=3");
    expect(paths()).toEqual(["/wallet", "/settings", "/settings?tab=3"]);
  });

  it("its state copied onto another page is not a step there", () => {
    step.addLeaveStep();
    window.history.replaceState(list[at].state, "", "/orders");
    expect(step.onLeaveStep()).toBe(false);
  });
});

describe("the browser's Back while something is not saved (the dashboard's forms and the designer)", () => {
  let pops: (() => void)[];
  let asks: (() => void)[];
  let held: boolean;
  const go = (n: number) => {
    at = Math.max(0, Math.min(list.length - 1, at + n));
    pops.slice().forEach((f) => f());
  };
  beforeEach(() => {
    vi.useFakeTimers();
    pops = [];
    asks = [];
    held = true;
    Object.assign(window.history, { go, forward: () => go(1), back: () => go(-1) });
    Object.assign(window, {
      scrollX: 0,
      scrollY: 0,
      scrollTo: ({ top }: { top: number }) => Object.assign(window, { scrollY: top }),
      requestAnimationFrame: (f: () => void) => setTimeout(f, 16),
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (n: ReturnType<typeof setTimeout>) => clearTimeout(n),
      addEventListener: (_: string, f: () => void) => pops.push(f),
      removeEventListener: (_: string, f: () => void) => (pops = pops.filter((x) => x !== f)),
    });
    vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
  });
  afterEach(() => vi.useRealTimers());
  const watch = (home = () => {}) => step.askOnBack({ held: () => held, ask: (then) => asks.push(then), home });

  it("asks at every Back, on the one step, and Yes leaves with no Back left over", () => {
    watch();
    for (let i = 1; i <= 3; i++) {
      go(-1);
      vi.advanceTimersByTime(400);
      expect([asks.length, at, list.length]).toEqual([i, 2, 3]);
    }
    guard.releaseLeave();
    asks[2]();
    expect(paths()[at]).toBe("/wallet");
  });

  it("with nothing before this page, Yes opens the home page", () => {
    list = [list[1]];
    at = 0;
    const home = vi.fn();
    watch(home);
    go(-1);
    guard.releaseLeave();
    asks[0]();
    expect(home).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(5_000);
    expect(home).toHaveBeenCalledOnce();
  });

  it("a Back that takes long is waited for: the home page never opens over it", () => {
    const home = vi.fn();
    watch(home);
    go(-1);
    guard.releaseLeave();
    const slow = vi.fn();
    Object.assign(window.history, { go: slow });
    asks[0]();
    vi.advanceTimersByTime(10_000);
    expect(slow).toHaveBeenCalledExactlyOnceWith(-2);
    expect(home).not.toHaveBeenCalled();
  });

  it("knows it after a reload too, and a page opened after this one is not one before it", () => {
    list = [list[1]];
    at = 0;
    const home = vi.fn();
    watch(home)();
    /* reloaded on the step, with other pages ahead of it */
    list.push({ state: null, url: `${B}/wallet` }, { state: null, url: `${B}/orders` });
    watch(home);
    go(-1);
    asks[0]();
    expect(home).toHaveBeenCalledOnce();
  });

  it("a filter or a tab changed while the step is there: still one step, and the address stays as changed", () => {
    watch();
    window.history.replaceState(null, "", "/settings?tab=2");
    expect([step.onLeaveStep(), list.length]).toEqual([true, 3]);
    go(-1);
    vi.advanceTimersByTime(400);
    expect([asks.length, at, paths()]).toEqual([1, 2, ["/wallet", "/settings?tab=2", "/settings?tab=2"]]);
    guard.releaseLeave();
    asks[0]();
    expect(paths()[at]).toBe("/wallet");
  });

  it("saved after a filter changed: the page under the step takes the changed address", () => {
    watch()();
    window.history.replaceState(null, "", "/settings?tab=2");
    const stop = step.dropLeaveStep();
    vi.advanceTimersByTime(500);
    expect([at, paths()[at], step.onLeaveStep()]).toEqual([1, "/settings?tab=2", false]);
    stop();
  });

  it("yes to another row of the same page (the address replaced): the step goes once the leaving is over", () => {
    watch()();
    guard.releaseLeave();
    window.history.replaceState({ __NA: true }, "", "/settings?t=2");
    const stop = step.dropLeaveStep();
    vi.advanceTimersByTime(500);
    expect(at).toBe(2);
    vi.advanceTimersByTime(1700);
    expect([at, paths()[at]]).toEqual([1, "/settings?t=2"]);
    stop();
  });

  it("two watchers of the page (the designer's and the small forms') take the step away once, not him out of the page", () => {
    watch()();
    /* as in a browser: a Back is done a moment after it is asked */
    const back = window.history.back.bind(window.history);
    Object.assign(window.history, { back: () => void setTimeout(back, 20) });
    const stops = [step.dropLeaveStep(), step.dropLeaveStep()];
    vi.advanceTimersByTime(3000);
    expect([at, paths()[at], step.onLeaveStep()]).toEqual([1, "/settings", false]);
    /* changed and saved again: the new step goes too */
    stops.forEach((f) => f());
    watch()();
    expect(at).toBe(2);
    const again = [step.dropLeaveStep(), step.dropLeaveStep()];
    vi.advanceTimersByTime(3000);
    expect([at, paths()[at]]).toEqual([1, "/settings"]);
    again.forEach((f) => f());
  });

  it("saved at the end of a long form: he stays there", () => {
    watch()();
    Object.assign(window, { scrollY: 1161 });
    /* the browser puts back where the entry under the step was left */
    const back = window.history.back.bind(window.history);
    Object.assign(window.history, { back: () => (back(), Object.assign(window, { scrollY: 68 })) });
    const stop = step.dropLeaveStep();
    vi.advanceTimersByTime(500);
    expect([at, window.scrollY]).toEqual([1, 1161]);
    stop();
  });

  it("saved, or loaded again with nothing changed: the step goes", () => {
    watch()();
    expect(at).toBe(2);
    const stop = step.dropLeaveStep();
    vi.advanceTimersByTime(500);
    expect([paths()[at], step.onLeaveStep()]).toEqual(["/settings", false]);
    stop();
  });
});
