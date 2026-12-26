/* The emails of a sweep that tells many stores (server/notify.ts queueNoticeEmail, sendQueuedNotices): one at a time on
   the shared clock, kept when Resend is busy, never sent twice, and one failure never stops the others. No database and
   no real email: both are stand-ins. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const t = vi.hoisted(() => ({ asked: [] as { to: string; key?: string }[], went: [] as string[], answers: [] as (number | "none")[], turns: 0, open: 0, most: 0 }));

vi.mock("./db", () => ({ db: async () => ({ query: async (_sql: string, [id]: string[]) => ({ rows: id === "0" ? [] : [{ email: `m${id}@example.test`, lang: "en", prefs: null }] }) }) }));
vi.mock("./resendPace", () => ({ resendTurn: async () => void t.turns++ }));
vi.mock("./email", () => ({
  emailOn: () => true,
  sendEmailSoon: () => { throw new Error("a sweep never sends unpaced"); },
  sendEmail: async (e: { to: string }, o: { key?: string } = {}) => {
    t.most = Math.max(t.most, ++t.open);
    await new Promise((r) => setTimeout(r, 1));
    t.open--;
    t.asked.push({ to: e.to, key: o.key });
    const a = t.answers.shift();
    if (a === "none") throw new Error("fetch failed");
    if (a) throw new Error(`Resend refused the email (${a})`);
    t.went.push(e.to);
  },
}));

const { queueNoticeEmail, sendQueuedNotices } = await import("./notify");
const queue = (globalThis as unknown as { bastahNoticeEmails: unknown[] }).bastahNoticeEmails;
const add = (id: number, still: () => Promise<boolean> = async () => true) => queueNoticeEmail({ accountId: String(id), kind: "freePaused", params: {}, noticeId: `9${id}`, still });
const to = (...ids: number[]) => ids.map((i) => `m${i}@example.test`);

beforeEach(() => {
  queue.length = 0;
  Object.assign(t, { asked: [], went: [], answers: [], turns: 0, open: 0, most: 0 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a sweep's emails", () => {
  it("go one at a time, each on its own turn and under its own key, once", async () => {
    for (let i = 1; i <= 5; i++) add(i);
    expect(await sendQueuedNotices()).toBe(5);
    expect([t.went, t.turns, t.most]).toEqual([to(1, 2, 3, 4, 5), 5, 1]);
    expect(new Set(t.asked.map((a) => a.key)).size).toBe(5);
    expect(await sendQueuedNotices()).toBe(0);
  });

  it("429: the run stops, nothing is lost, and the next run sends it under the same key", async () => {
    for (let i = 1; i <= 3; i++) add(i);
    t.answers = [0, 429];
    expect(await sendQueuedNotices()).toBe(1);
    expect(t.asked.length).toBe(2);
    expect(await sendQueuedNotices()).toBe(2);
    expect(t.went).toEqual(to(1, 2, 3));
    expect(t.asked[2]).toEqual(t.asked[1]);
  });

  it("one that is refused, or gets no answer, doesn't stop the others; only the second is tried again, a few times", async () => {
    for (let i = 1; i <= 3; i++) add(i);
    t.answers = [422, "none"];
    expect(await sendQueuedNotices()).toBe(1);
    expect(t.went).toEqual(to(3));
    for (let i = 0; i < 9; i++) {
      t.answers = [500];
      await sendQueuedNotices();
    }
    expect(t.asked.filter((a) => a.to === to(1)[0]).length).toBe(1);
    expect(t.asked.filter((a) => a.to === to(2)[0]).length).toBe(5);
    expect(queue.length).toBe(0);
  });

  it("409 under its key: it went already", async () => {
    add(1);
    t.answers = [409];
    expect(await sendQueuedNotices()).toBe(1);
    expect(queue.length).toBe(0);
  });

  it("news that no longer holds, or an account that is gone, takes no turn; a check that fails is asked again", async () => {
    add(1, async () => false);
    add(0);
    let n = 0;
    add(2, async () => { if (!n++) throw new Error("database away"); return true; });
    expect(await sendQueuedNotices()).toBe(0);
    expect(t.turns).toBe(0);
    expect(await sendQueuedNotices()).toBe(1);
    expect(t.went).toEqual(to(2));
  });

  it("two runs at once never send the same one twice", async () => {
    for (let i = 1; i <= 6; i++) add(i);
    await Promise.all([sendQueuedNotices(), sendQueuedNotices()]);
    expect([...t.went].sort()).toEqual(to(1, 2, 3, 4, 5, 6));
  });

  it("one that waited over 12 hours is dropped", async () => {
    add(1);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 13 * 3_600_000);
    expect(await sendQueuedNotices()).toBe(0);
    expect([t.asked, queue.length]).toEqual([[], 0]);
  });
});
