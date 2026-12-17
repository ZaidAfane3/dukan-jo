/* The limit on guessing a store's discount codes (server/couponGuesses.ts, owner decision #36 and "count per stores"),
   with a fake clock and Diwan's default numbers (10 wrong codes per visitor per store, blocked 2 hours, 300 wrong codes
   per store in 15 minutes). No database: the setting is read from a stand-in. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COUPON_GUESS_DEFAULTS } from "@/components/diwan/platformSettings";
import type { FoundStore } from "./auth";

vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));
vi.mock("./settings", () => ({ readSetting: async () => COUPON_GUESS_DEFAULTS }));

const { couponTry } = await import("./couponGuesses");

const req = (ip: string) => ({ headers: new Headers({ "cf-connecting-ip": ip }) });
let n = 0;
/* a store of its own for each test (the counts are kept in this server's memory) */
const newStore = () => `store-${++n}` as FoundStore;

/** One code tried and answered: true when it could be tried at all */
async function guess(ip: string, shop: FoundStore, wrong = true): Promise<boolean> {
  const done = await couponTry(req(ip), shop);
  if (!done) return false;
  done(wrong);
  return true;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-17T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("couponTry", () => {
  it("10 wrong codes, then blocked at that store for 2 hours, then a fresh allowance", async () => {
    const shop = newStore();
    for (let i = 0; i < 10; i++) expect(await guess("1.1.1.1", shop)).toBe(true);
    expect(await guess("1.1.1.1", shop)).toBe(false);
    /* still blocked a minute before the 2 hours end */
    vi.advanceTimersByTime(2 * 3_600_000 - 60_000);
    expect(await guess("1.1.1.1", shop)).toBe(false);
    vi.advanceTimersByTime(60_000);
    for (let i = 0; i < 10; i++) expect(await guess("1.1.1.1", shop)).toBe(true);
    expect(await guess("1.1.1.1", shop)).toBe(false);
  });

  it("right codes never count", async () => {
    const shop = newStore();
    for (let i = 0; i < 50; i++) expect(await guess("2.2.2.2", shop, false)).toBe(true);
    for (let i = 0; i < 9; i++) await guess("2.2.2.2", shop);
    expect(await guess("2.2.2.2", shop, false)).toBe(true);
  });

  it("counted per store: blocked at one store, still free at another (one carrier address, many customers)", async () => {
    const a = newStore();
    const b = newStore();
    for (let i = 0; i < 10; i++) await guess("3.3.3.3", a);
    expect(await guess("3.3.3.3", a)).toBe(false);
    expect(await guess("3.3.3.3", b)).toBe(true);
  });

  it("another visitor at the same store is not blocked by the first one", async () => {
    const shop = newStore();
    for (let i = 0; i < 10; i++) await guess("4.4.4.4", shop);
    expect(await guess("4.4.4.5", shop)).toBe(true);
  });

  it("codes sent at the same moment (double clicks, scripts) can't all pass before the answers come", async () => {
    const shop = newStore();
    const waiting = await Promise.all(Array.from({ length: 15 }, () => couponTry(req("5.5.5.5"), shop)));
    expect(waiting.filter(Boolean)).toHaveLength(10);
  });

  it("answering the same try twice counts it once", async () => {
    const shop = newStore();
    const done = await couponTry(req("6.6.6.6"), shop);
    expect(done).not.toBeNull();
    for (let i = 0; i < 20; i++) done?.(true);
    for (let i = 0; i < 9; i++) expect(await guess("6.6.6.6", shop)).toBe(true);
    expect(await guess("6.6.6.6", shop)).toBe(false);
  });

  it("an IPv6 visitor counts by his /64, so changing the end of his address gives no new tries", async () => {
    const shop = newStore();
    for (let i = 0; i < 10; i++) await guess(`2001:db8:1:2::${i + 1}`, shop);
    expect(await guess("2001:db8:1:2:ffff::9", shop)).toBe(false);
    expect(await guess("2001:db8:1:3::1", shop)).toBe(true);
  });

  it("a store flooded with wrong codes from many addresses: the next wrong code blocks its visitor at once", async () => {
    const shop = newStore();
    for (let i = 0; i < 300; i++) await guess(`10.0.${Math.floor(i / 250)}.${i % 250}`, shop);
    /* a new visitor: his first code still gets checked, and a right one goes through */
    expect(await guess("7.7.7.7", shop, false)).toBe(true);
    expect(await guess("7.7.7.7", shop)).toBe(true);
    /* that wrong one blocked him */
    expect(await guess("7.7.7.7", shop, false)).toBe(false);
    /* other stores are untouched */
    expect(await guess("7.7.7.7", newStore())).toBe(true);
  });

  it("no address header at all counts as one visitor ('local'), never a crash", async () => {
    const shop = newStore();
    for (let i = 0; i < 10; i++) expect(await couponTry({ headers: new Headers() }, shop).then((d) => (d?.(true), !!d))).toBe(true);
    expect(await couponTry({ headers: new Headers() }, shop)).toBeNull();
  });
});
