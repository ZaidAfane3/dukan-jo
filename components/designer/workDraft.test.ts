/* His unsaved work goes to the draft by itself: 3 s after his last edit, at most every 6 s, never while it is held */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* the hook, run by hand: what it remembers, and the effect of the last draw */
const react = vi.hoisted(() => ({ refs: [] as { current: unknown }[], at: 0, stop: null as null | (() => void), was: [] as unknown[] }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useRef: (v: unknown) => (react.refs[react.at] ??= { current: v }) && react.refs[react.at++],
  useEffect: (f: () => (() => void) | undefined, on: unknown[]) => {
    if (react.was.length && on.every((x, i) => x === react.was[i])) return;
    react.stop?.();
    react.was = on;
    react.stop = f() ?? null;
  },
}));
const hook = await import("./workDraft");

const kept: (string | null)[] = [];
let held = false;
let now: string | null = null;
const draw = (work: string | null) => {
  react.at = 0;
  now = work;
  return hook.useWorkDraft(work, () => held, async () => void kept.push(now));
};
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(react, { refs: [], stop: null, was: [] });
  kept.length = 0;
  held = false;
});
afterEach(() => vi.useRealTimers());

describe("his unsaved work", () => {
  it("is kept 3 s after his last edit, once", () => {
    draw("a");
    vi.advanceTimersByTime(2_000);
    draw("b");
    vi.advanceTimersByTime(2_900);
    expect(kept).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(kept).toEqual(["b"]);
    draw("b");
    vi.advanceTimersByTime(20_000);
    expect(kept).toEqual(["b"]);
  });
  it("typing without a stop: 6 s after the first edit not kept", () => {
    for (let i = 0; i < 13; i++) {
      draw(`w${i}`);
      vi.advanceTimersByTime(1_000);
    }
    expect(kept.length).toBe(2);
  });
  it("waits while a picture is cut or a Save is on its way; a Save that kept it all leaves nothing to keep", () => {
    held = true;
    draw("a");
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
    draw(null);
    held = false;
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
  });
  it("work handed over to another tab, or left with it kept, is never dropped after it; changes he took back are", () => {
    const work = (dirty: boolean, text: string, left: string | null) => draw(hook.workToKeep(dirty, text, left));
    work(true, "a", null);
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a"]);
    /* typed on, then handed over before that was sent: kept in this browser, and it counts as saved here */
    work(true, "b", null).isKept("b");
    work(false, "b", "b");
    vi.advanceTimersByTime(20_000);
    expect(kept).toEqual(["a"]);
    /* the tab goes on: his next work is kept, and back at the work handed over that is kept again */
    work(true, "c", "b");
    vi.advanceTimersByTime(3_100);
    work(false, "b", "b");
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a", "c", "b"]);
    /* nothing was handed over: taken back is dropped */
    work(false, "saved", "b");
    vi.advanceTimersByTime(3_100);
    expect(kept).toEqual(["a", "c", "b", ""]);
  });
  it("what the page opened on is kept already", () => {
    react.at = 0;
    hook.useWorkDraft(null, () => held, async () => void kept.push("x")).isKept("a");
    draw("a");
    vi.advanceTimersByTime(10_000);
    expect(kept).toEqual([]);
  });
});
