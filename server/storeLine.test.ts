/* A rush on one store never takes the whole pool (server/storeLine.ts): a few of its requests hold a connection, the
   others wait outside, in order, and none is lost. */
import { afterEach, describe, expect, it, vi } from "vitest";

const pool = { held: 0, most: 0, taken: 0, thrown: 0, fail: false };
vi.mock("./db", () => ({
  db: async () => ({
    connect: async () => {
      if (pool.fail) throw new Error("no connection");
      pool.most = Math.max(pool.most, ++pool.held);
      pool.taken++;
      return { release: (broken?: boolean) => void (pool.held--, broken && pool.thrown++) };
    },
  }),
}));
import { connectInLine, STORE_AT_ONCE } from "./storeLine";

const lines = () => (globalThis as unknown as { __bastahStoreLines: Map<string, unknown> }).__bastahStoreLines.size;
const soon = () => new Promise((r) => setTimeout(r, 1));

afterEach(() => {
  vi.useRealTimers();
  Object.assign(pool, { held: 0, most: 0, taken: 0, thrown: 0, fail: false });
});

describe("the line of one store", () => {
  it("forty at once: never more than its share, all of them served, in the order they came", async () => {
    const served: number[] = [];
    await Promise.all(
      Array.from({ length: 40 }, async (_, i) => {
        const { free } = await connectInLine("rush");
        served.push(i);
        await soon();
        free();
      }),
    );
    expect(pool.most).toBe(STORE_AT_ONCE);
    /* handed from one to the next, never back to the end of the pool's own line */
    expect(pool.taken).toBe(STORE_AT_ONCE);
    expect(served).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(pool.held).toBe(0);
    expect(lines()).toBe(0);
  });

  it("another store doesn't wait behind it", async () => {
    const mine = await Promise.all(Array.from({ length: STORE_AT_ONCE }, () => connectInLine("rush")));
    const waits = connectInLine("rush");
    const other = await connectInLine("quiet");
    other.free();
    for (const x of mine) x.free();
    (await waits).free();
    expect(lines()).toBe(0);
  });

  it("one whose transaction could not be ended is thrown away, and the next one gets its own", async () => {
    const [a, ...rest] = await Promise.all(Array.from({ length: STORE_AT_ONCE }, () => connectInLine("rush")));
    const waits = connectInLine("rush");
    a.free(true);
    const next = await waits;
    expect(next.c).not.toBe(a.c);
    expect([pool.thrown, pool.taken]).toEqual([1, STORE_AT_ONCE + 1]);
    next.free();
    for (const x of rest) x.free();
    expect([pool.held, lines()]).toEqual([0, 0]);
  });

  it("no connection to be had: the error is the caller's, and its place goes to the next one", async () => {
    pool.fail = true;
    const all = await Promise.allSettled(Array.from({ length: 20 }, () => connectInLine("rush")));
    expect(all.every((x) => x.status === "rejected")).toBe(true);
    expect(lines()).toBe(0);
  });

  it("one that waits too long gives up, and takes no one's place", async () => {
    vi.useFakeTimers();
    const mine = await Promise.all(Array.from({ length: STORE_AT_ONCE }, () => connectInLine("rush")));
    const gaveUp = expect(connectInLine("rush")).rejects.toThrow("waited too long");
    await vi.advanceTimersByTimeAsync(30_000);
    await gaveUp;
    const next = connectInLine("rush");
    for (const x of mine) x.free();
    (await next).free();
    expect(pool.held).toBe(0);
    expect(lines()).toBe(0);
  });
});
