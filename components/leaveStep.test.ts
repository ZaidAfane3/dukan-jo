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
