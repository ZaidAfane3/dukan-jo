/* What a page keeps of one account must not reach the next one signed in on the same tab: the ratings of the reviews block
   and the return days his preview promises (storefront/ratings.ts, storeReturnsNow.ts) */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { status: number; data: Record<string, unknown> } | null;
const calls: { path: string; give: (a: Answer) => void }[] = [];
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: (path: string) => new Promise<Answer>((give) => calls.push({ path, give })) }));

import { accountChanged } from "./accountChange";
import { ownRatings } from "./storefront/ratings";
import { askReturnSettings, returnDaysNow, returnDaysSure, returnSettingsNow } from "./storeReturnsNow";

const settings = (days: number, ask = true): Answer => ({ status: 200, data: { settings: { on: true, ask, days, except: [], digital: false } } });

beforeEach(() => {
  accountChanged();
  calls.length = 0;
});

describe("ratings of the merchant's own preview", () => {
  it("asked once an account, again after another one signs in", () => {
    void ownRatings();
    void ownRatings();
    expect(calls).toHaveLength(1);
    accountChanged();
    void ownRatings();
    expect(calls).toHaveLength(2);
  });
  it("a late failure of the first account's ask does not forget the second's", async () => {
    const first = ownRatings();
    accountChanged();
    const second = ownRatings();
    calls[0].give(null);
    await first;
    expect(ownRatings()).toBe(second);
  });
  it("a failure is asked again", async () => {
    const first = ownRatings();
    calls[0].give(null);
    expect(await first).toEqual([]);
    void ownRatings();
    expect(calls).toHaveLength(2);
  });
});

describe("the return days of the merchant's own preview", () => {
  it("Diwan's until his are read, and an invoice says none until then", async () => {
    expect([returnDaysNow(), returnDaysSure()]).toEqual([7, null]);
    const p = askReturnSettings();
    calls[0].give(settings(14));
    await p;
    expect([returnDaysNow(), returnDaysSure()]).toEqual([14, 14]);
  });
  it("a save shows at once; none when customers can't ask", () => {
    returnSettingsNow({ on: true, ask: true, days: 3 });
    expect(returnDaysNow()).toBe(3);
    returnSettingsNow({ on: true, ask: false, days: 3 });
    expect(returnDaysNow()).toBeNull();
  });
  it("the first account's days, and its late answer, never reach the second", async () => {
    returnSettingsNow({ on: true, ask: true, days: 30 });
    const p = askReturnSettings();
    accountChanged();
    expect(returnDaysNow()).toBe(7);
    calls[0].give(settings(30));
    await p;
    expect(returnDaysNow()).toBe(7);
  });
});
