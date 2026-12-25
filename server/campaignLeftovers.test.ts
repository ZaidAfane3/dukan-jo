/* A stopped campaign whose last batch had no clear answer (server/campaigns.ts, server/merchantCampaigns.ts lookAgain):
   the worker ends, wakes once when that batch can be settled, and leaves no timer when there is none. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* seconds until the oldest unsettled batch can be settled (null: none), and how many times a worker looked */
let wait: number | null = null;
let looks = 0;
const query = async (sql: string) => {
  if (sql.includes("EXTRACT(EPOCH")) return (looks++, { rows: [{ wait }] });
  return { rows: [] };
};
vi.mock("./db", () => ({ db: async () => ({ query }) }));

const workers = [
  ["stores' campaigns", async () => (await import("./campaigns")).kickCampaigns, "dukkanCampaigns"],
  ["Bastah's campaigns", async () => (await import("./merchantCampaigns")).kickMerchantCampaigns, "dukkanMerchantCampaigns"],
] as const;

describe.each(workers)("%s: a batch left by a stopped campaign", (_name, load, key) => {
  let kick: () => void;
  const run = () => (globalThis as unknown as Record<string, { running: boolean; retry: unknown }>)[key];
  beforeEach(async () => {
    kick = await load();
    vi.useFakeTimers();
    looks = 0;
  });
  afterEach(() => {
    vi.clearAllTimers();
    run().retry = null;
    vi.useRealTimers();
  });

  it("none: the worker ends with no timer left", async () => {
    wait = null;
    kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(looks).toBe(1);
    expect(run().running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("one: it ends, wakes once when the batch is old enough, then ends for good", async () => {
    wait = 100;
    kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(run().running).toBe(false);
    /* kicked again meanwhile: still one timer */
    kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    looks = 0;
    await vi.advanceTimersByTimeAsync(100_000);
    expect(looks).toBe(0);
    wait = null;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(looks).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("one that can't be settled (overdue) is looked at every 5 seconds at most, never in a busy loop", async () => {
    wait = -50;
    kick();
    await vi.advanceTimersByTimeAsync(20_500);
    expect(looks).toBe(5);
  });
});
