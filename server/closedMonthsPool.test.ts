/* Closing a month holds one pool connection for its snapshot (server/closedMonths.ts inSnapshot) for the whole closing.
   Every read inside must go through that connection: one that asks the pool for a second (the order archive setting in
   storeArchive, the commission setting in storeCommission) waits for good once every connection is held by a closing,
   so ten closings at once stalled the whole server (r2 PR #47). Here the pool has ONE connection and refuses a second
   while it is held, as pg-pool would after its wait: the closing must finish without asking for it. No database: every
   query is answered by a stand-in (an empty store made in October 2026). */
import { describe, expect, it, vi } from "vitest";

type Rows = { rows: Record<string, unknown>[] };
const seen = { second: [] as string[] };

/* the stand-in database: the store's account and the months it saves, nothing else */
const answer = async (sql: string, params?: unknown[]): Promise<Rows> => {
  if (/FROM accounts WHERE id/.test(sql)) return { rows: [{ created_at: new Date("2026-10-05T09:00:00Z") }] };
  /* each closed month saved (by this request) */
  if (/INSERT INTO closed_months/.test(sql)) return { rows: [{ month: params?.[1] }] };
  return { rows: [] };
};

/* a pool of one connection: pool.query or connect while it is held is the wait that never ends */
const pool = (() => {
  let held = false;
  return {
    idleCount: 0,
    connect: async () => {
      if (held) throw new Error("a second connection asked while the only one is held");
      held = true;
      return { query: async (sql: string, params?: unknown[]) => answer(sql, params), release: () => void (held = false) };
    },
    query: async (sql: string, params?: unknown[]) => {
      if (held) {
        seen.second.push(sql.replace(/\s+/g, " ").trim().slice(0, 80));
        throw new Error("timeout exceeded when trying to connect");
      }
      return answer(sql, params);
    },
  };
})();

vi.mock("./db", () => ({ db: async () => pool }));
vi.mock("./storeVisits", () => ({ monthVisitDays: async () => [], visitStats: async () => null }));

describe("a month closes through its one snapshot connection (r2 PR #47)", () => {
  it("with a pool of one connection, closing October and November never asks for a second", async () => {
    const { closedMonths } = await import("./closedMonths");
    const now = Date.parse("2026-12-20T12:00:00+03:00");
    const got = await closedMonths("990003", ["2026-10", "2026-11"], now);
    expect(seen.second).toEqual([]);
    expect([...got.keys()].sort()).toEqual(["2026-10", "2026-11"]);
  });
});
