/* Double clicks and retries (server/onceKey.ts onceByKey: something made once per key), and a slow or dead network
   (components/timeoutSignal.ts: a request that never answers ends with an error). */
import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { timeoutSignal } from "@/components/timeoutSignal";
import { onceByKey } from "./onceKey";

const made = () => {
  let n = 0;
  return { count: () => n, make: async () => NextResponse.json({ result: "ok", n: ++n }) };
};

describe("onceByKey (duplicate submissions)", () => {
  it("the same key twice (a double click): made once, both get the same answer", async () => {
    const m = made();
    const [a, b] = await Promise.all([onceByKey("acct:1|page", "key-aaaaaaaa", m.make), onceByKey("acct:1|page", "key-aaaaaaaa", m.make)]);
    expect(m.count()).toBe(1);
    expect(await a.json()).toEqual({ result: "ok", n: 1 });
    expect(await b.json()).toEqual({ result: "ok", n: 1 });
  });

  it("another person with the same key is not given the first one's answer", async () => {
    const m = made();
    await onceByKey("acct:1|ticket", "key-bbbbbbbb", m.make);
    await onceByKey("acct:2|ticket", "key-bbbbbbbb", m.make);
    expect(m.count()).toBe(2);
  });

  it("no key, or a key that is not one (too short, symbols, an object): runs every time", async () => {
    const m = made();
    for (const key of [undefined, null, "", "short", "has spaces in it", "<script>alert(1)</script>", { k: 1 }, "x".repeat(81)]) await onceByKey("acct:3|x", key, m.make);
    expect(m.count()).toBe(8);
  });

  it("a refused or failed answer is not kept, so the corrected try runs", async () => {
    let n = 0;
    const fail = async () => NextResponse.json({ result: "invalid" }, { status: 400 });
    const ok = async () => NextResponse.json({ result: "ok", n: ++n });
    expect((await onceByKey("acct:4|x", "key-cccccccc", fail)).status).toBe(400);
    expect((await onceByKey("acct:4|x", "key-cccccccc", ok)).status).toBe(200);
    expect(n).toBe(1);
  });

  it("an error thrown while making it is passed on and not kept", async () => {
    await expect(onceByKey("acct:5|x", "key-dddddddd", async () => { throw new Error("database down"); })).rejects.toThrow("database down");
    const m = made();
    await onceByKey("acct:5|x", "key-dddddddd", m.make);
    expect(m.count()).toBe(1);
  });

  it("after 10 minutes the same key makes it again", async () => {
    vi.useFakeTimers();
    try {
      const m = made();
      await onceByKey("acct:6|x", "key-eeeeeeee", m.make);
      vi.advanceTimersByTime(10 * 60_000 + 1);
      await onceByKey("acct:6|x", "key-eeeeeeee", m.make);
      expect(m.count()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("timeoutSignal (slow or dead network)", () => {
  afterEach(() => vi.useRealTimers());

  it("a request that never answers is stopped after its time, with a timeout error", () => {
    vi.useFakeTimers();
    const s = timeoutSignal(5000);
    vi.advanceTimersByTime(4999);
    expect(s.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(s.aborted).toBe(true);
    expect((s.reason as DOMException).name).toBe("TimeoutError");
  });

  it("stopped at once when the page's own signal stops (the page closed), or was already stopped", () => {
    const page = new AbortController();
    const s = timeoutSignal(60_000, page.signal);
    page.abort("left");
    expect(s.aborted).toBe(true);
    expect(s.reason).toBe("left");
    const gone = new AbortController();
    gone.abort("gone");
    expect(timeoutSignal(60_000, gone.signal).aborted).toBe(true);
  });

  it("zero or negative time: stops on the next tick, never hangs", () => {
    vi.useFakeTimers();
    const s = timeoutSignal(-5);
    vi.advanceTimersByTime(1);
    expect(s.aborted).toBe(true);
  });

  it("a fetch to a server that never answers ends with an error instead of waiting forever", async () => {
    vi.useFakeTimers();
    const neverAnswers = (_url: string, init: { signal: AbortSignal }) =>
      new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));
    const p = neverAnswers("/api/x", { signal: timeoutSignal(3000) });
    vi.advanceTimersByTime(3000);
    await expect(p).rejects.toMatchObject({ name: "TimeoutError" });
  });
});
