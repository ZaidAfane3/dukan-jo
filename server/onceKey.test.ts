/* Double clicks and retries (server/onceKey.ts onceByKey: a change is done once per key), and a slow or dead network
   (components/timeoutSignal.ts: a request that never answers ends with an error). */
import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { timeoutSignal } from "@/components/timeoutSignal";
import { isSealed, open } from "./crypto";
import { onceByKey } from "./onceKey";

/* the table request_answers (server/schema.ts), its answers opened on the way out as server/db.ts does */
const table = vi.hoisted(() => new Map<string, { status: number; body: string; at: number }>());
vi.mock("./db", () => ({
  db: async () => ({
    query: async (sql: string, v: unknown[]) => {
      if (sql.startsWith("SELECT")) {
        const r = table.get(v[0] as string);
        return { rows: r && Date.now() - r.at < (v[1] as number) * 60_000 ? [{ status: r.status, body: open(r.body) }] : [] };
      }
      if (sql.startsWith("INSERT")) table.set(v[0] as string, { status: v[1] as number, body: v[2] as string, at: Date.now() });
      return { rows: [] };
    },
  }),
}));

const made = () => {
  let n = 0;
  return { count: () => n, make: async () => NextResponse.json({ result: "ok", n: ++n }) };
};
const req = (key: string | null, body: unknown = { a: 1 }, method = "POST", path = "/api/x") =>
  new NextRequest(`http://localhost${path}`, { method, headers: key === null ? {} : { "x-request-key": key }, body: JSON.stringify(body) });

describe("onceByKey (duplicate submissions)", () => {
  it("the same key twice at once (a double click): done once, both get the same answer", async () => {
    const m = made();
    const [a, b] = await Promise.all([onceByKey("a:1", req("key-aaaaaaaa"), m.make), onceByKey("a:1", req("key-aaaaaaaa"), m.make)]);
    expect(m.count()).toBe(1);
    expect(await a.json()).toEqual({ result: "ok", n: 1 });
    expect(await b.json()).toEqual({ result: "ok", n: 1 });
  });

  it("sent again after the server restarted: still the first answer, kept sealed", async () => {
    const m = made();
    await onceByKey("a:1", req("key-restart1"), m.make);
    vi.resetModules();
    const again = await (await import("./onceKey")).onceByKey("a:1", req("key-restart1"), m.make);
    expect(m.count()).toBe(1);
    expect([again.status, await again.json()]).toEqual([200, { result: "ok", n: 1 }]);
    expect([...table.values()].every((r) => isSealed(r.body))).toBe(true);
  });

  it("another person, address, method or body with the same key is another request", async () => {
    const m = made();
    const k = "key-bbbbbbbb";
    await onceByKey("a:1", req(k), m.make);
    await onceByKey("a:2", req(k), m.make);
    await onceByKey("a:1", req(k, { a: 1 }, "POST", "/api/y"), m.make);
    await onceByKey("a:1", req(k, { a: 1 }, "PUT"), m.make);
    await onceByKey("a:1", req(k, { a: 1, password: "other" }), m.make);
    expect(m.count()).toBe(5);
  });

  it("a big body (pictures) is still read whole by the route, and is done once", async () => {
    const big = { p: "x".repeat(900_000) };
    let read = 0;
    const go = (r: NextRequest) => onceByKey("a:1", r, async () => ((read = (await r.json()).p.length), NextResponse.json({ result: "ok" })));
    await go(req("key-bigbody1", big));
    expect(read).toBe(900_000);
    read = 0;
    await go(req("key-bigbody1", big));
    expect(read).toBe(0);
  });

  it("a POST that only sets something keeps its answer ten minutes, one that makes something a day", async () => {
    const m = made();
    const old = (min: number) => table.forEach((r) => (r.at -= min * 60_000));
    const set = () => onceByKey("a:6", req("key-settings"), m.make, "set");
    await set();
    old(9);
    await set();
    expect(m.count()).toBe(1);
    old(2);
    await set();
    expect(m.count()).toBe(2);
    await onceByKey("a:6", req("key-makesone"), m.make);
    old(60);
    await onceByKey("a:6", req("key-makesone"), m.make);
    expect(m.count()).toBe(3);
  });

  it("no key, or one that is not a key: runs every time", async () => {
    const m = made();
    for (const key of [null, "", "short", "has spaces in it", "<script>alert(1)</script>", "x".repeat(81)]) await onceByKey("a:3", req(key), m.make);
    expect(m.count()).toBe(6);
  });

  it("a refused or failed answer is not kept, so a later try runs", async () => {
    const m = made();
    expect((await onceByKey("a:4", req("key-cccccccc"), async () => NextResponse.json({ result: "invalid" }, { status: 400 }))).status).toBe(400);
    expect((await onceByKey("a:4", req("key-cccccccc"), m.make)).status).toBe(200);
    expect(m.count()).toBe(1);
  });

  it("an error thrown while making it is passed on and not kept", async () => {
    await expect(onceByKey("a:5", req("key-dddddddd"), async () => { throw new Error("database down"); })).rejects.toThrow("database down");
    const m = made();
    await onceByKey("a:5", req("key-dddddddd"), m.make);
    expect(m.count()).toBe(1);
  });

  it("what was made is known for a day; a setting's change for 10 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const m = made();
      for (const method of ["POST", "PATCH"]) await onceByKey("a:6", req("key-eeeeeeee", {}, method), m.make);
      vi.setSystemTime(Date.now() + 11 * 60_000);
      await onceByKey("a:6", req("key-eeeeeeee", {}, "POST"), m.make);
      expect(m.count()).toBe(2);
      await onceByKey("a:6", req("key-eeeeeeee", {}, "PATCH"), m.make);
      expect(m.count()).toBe(3);
      vi.setSystemTime(Date.now() + 25 * 3_600_000);
      await onceByKey("a:6", req("key-eeeeeeee", {}, "POST"), m.make);
      expect(m.count()).toBe(4);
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
