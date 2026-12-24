/* His courier's files when the server can't be read: asked again, never taken for an empty list */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askUntilRead } from "./partnerProofs";

let shown: (() => void)[] = [];
const doc = { hidden: false, addEventListener: (_: string, f: () => void) => void shown.push(f), removeEventListener: (_: string, f: () => void) => void (shown = shown.filter((x) => x !== f)) };
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("askUntilRead", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    doc.hidden = false;
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("document", doc);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const run = (answers: (string[] | null | Error)[]) => {
    const ask = vi.fn(async () => {
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return a ?? null;
    });
    const got = vi.fn();
    const failed = vi.fn();
    return { ask, got, failed, ...askUntilRead(ask, got, failed) };
  };

  it("an empty list that was read is an answer", async () => {
    const r = run([[]]);
    await pass(0);
    expect(r.got).toHaveBeenCalledWith([]);
    expect(r.failed).not.toHaveBeenCalled();
    await pass(300_000);
    expect(r.ask).toHaveBeenCalledTimes(1);
  });
  it("a failure is said and asked again by itself, then stops once read", async () => {
    const r = run([null, new Error("offline"), ["a"]]);
    await pass(0);
    expect(r.failed).toHaveBeenCalledTimes(1);
    expect(r.got).not.toHaveBeenCalled();
    await pass(5_000);
    expect(r.failed).toHaveBeenCalledTimes(2);
    await pass(10_000);
    expect(r.got).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([]);
  });
  it("Try again and coming back to the tab ask at once; a hidden tab waits; a closed page stops", async () => {
    const r = run([null, null, null, ["a"]]);
    await pass(0);
    r.retry();
    await pass(0);
    expect(r.ask).toHaveBeenCalledTimes(2);
    doc.hidden = true;
    await pass(60_000);
    expect(r.ask).toHaveBeenCalledTimes(2);
    doc.hidden = false;
    shown.forEach((f) => f());
    await pass(0);
    expect(r.ask).toHaveBeenCalledTimes(3);
    r.stop();
    await pass(300_000);
    expect(r.ask).toHaveBeenCalledTimes(3);
    expect(r.got).not.toHaveBeenCalled();
  });
});
