/* Sending a change (sendChange.ts): a double press goes once, a retry after a lost answer is the same request, and a new
   press after an answer is a new one. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./connection", () => ({ noteNoConnection: vi.fn() }));
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });

type Sent = { path: string; method: string; key: string | null; body: unknown };
let sent: Sent[] = [];
/* what each request gets, in order: a status, or "lost" (done, but its answer never came), or "cut" (cut off on the way) */
let answers: (number | "lost" | "cut")[] = [];
vi.stubGlobal("fetch", async (path: string, o: { method: string; headers: Record<string, string>; body?: string }) => {
  sent.push({ path, method: o.method, key: o.headers["X-Request-Key"] ?? null, body: o.body && JSON.parse(o.body) });
  const a = answers.shift() ?? 200;
  await Promise.resolve();
  if (a === "lost") throw new TypeError("Failed to fetch");
  return new Response(a === "cut" ? '{"result":' : JSON.stringify({ result: "ok" }), { status: a === "cut" ? 200 : a });
});
let sendChange: typeof import("./sendChange").sendChange;
const load = async () => {
  vi.resetModules();
  ({ sendChange } = await import("./sendChange"));
};
const keys = () => sent.map((x) => x.key);
const later = () => vi.setSystemTime(Date.now() + 5_000);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  kept.clear();
  sent = [];
  answers = [];
  await load();
});

describe("sendChange", () => {
  it("a double press goes once, both presses get the answer, also when the second comes just after it", async () => {
    const [a, b] = await Promise.all([sendChange("/api/x", "POST", { n: 1 }), sendChange("/api/x", "POST", { n: 1 })]);
    expect([a, b]).toEqual([{ ok: true, status: 200, data: { result: "ok" } }, a]);
    await sendChange("/api/x", "POST", { n: 1 });
    expect(sent).toHaveLength(1);
    later();
    await sendChange("/api/x", "POST", { n: 1 });
    expect(sent).toHaveLength(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it("no answer, the server's own error or an answer cut off: the same change again has the same key, also after a reload", async () => {
    answers = ["lost", 503, "cut"];
    for (const status of [0, 503, 0]) expect((await sendChange("/api/x", "POST", { n: 1 })).status).toBe(status);
    await load();
    expect((await sendChange("/api/x", "POST", { n: 1 })).ok).toBe(true);
    expect(sent).toHaveLength(4);
    expect(new Set(keys()).size).toBe(1);
    expect(keys()[0]).toMatch(/^[A-Za-z0-9_-]{8,80}$/);
  });

  it("a refused change, or other words, or another person: another key", async () => {
    answers = [400, "lost", "lost"];
    await sendChange("/api/x", "POST", { n: 1 });
    await sendChange("/api/x", "POST", { n: 1 }, { who: "a@b.test" });
    await sendChange("/api/x", "POST", { n: 2 }, { who: "a@b.test" });
    await sendChange("/api/x", "POST", { n: 1 }, { who: "c@d.test" });
    expect(new Set(keys()).size).toBe(4);
  });

  it("on (lost), off, on again: the last one is a new request, not the first one's answer", async () => {
    answers = ["lost"];
    for (const on of [true, false, true]) await sendChange("/api/x/1", "PATCH", { on });
    expect(sent.map((x) => x.body)).toEqual([{ on: true }, { on: false }, { on: true }]);
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  it("no answer in two tabs of the browser: one request, and answered in one of them the same change later is a new one in both", async () => {
    const { sendChange: here } = await import("./sendChange");
    await load();
    const there = sendChange;
    answers = ["lost", "lost"];
    await here("/api/x", "POST", { n: 1 }, { who: "a@b.test" });
    await there("/api/x", "POST", { n: 1 }, { who: "a@b.test" });
    await here("/api/x", "POST", { n: 1 }, { who: "a@b.test" });
    expect(new Set(keys()).size).toBe(1);
    expect(kept.get("bastah-sending")).toBe("{}");
    answers = ["lost"];
    await there("/api/x", "POST", { n: 1 }, { who: "a@b.test" });
    expect(keys()[3]).not.toBe(keys()[0]);
  });

  it("an answer that says nothing of the change, after a lost one: the same change again is still that request", async () => {
    const page = () => new Response("<html>", { status: 403 });
    answers = ["lost", 429];
    for (let i = 0; i < 2; i++) await sendChange("/api/x", "POST", { n: 1 });
    vi.stubGlobal("fetch", vi.fn(globalThis.fetch).mockImplementationOnce(async () => page()));
    expect((await sendChange("/api/x", "POST", { n: 1 })).status).toBe(403);
    await sendChange("/api/x", "POST", { n: 1 });
    expect(new Set(keys()).size).toBe(1);
    expect(kept.get("bastah-sending")).toBe("{}");
  });

  it("says when an earlier press sent the same request; the same press sent once more is none", async () => {
    answers = ["lost", "lost", "lost"];
    expect((await sendChange("/api/x", "POST", { n: 1 })).before).toBeUndefined();
    expect((await sendChange("/api/x", "POST", { n: 1 }, { retry: true })).before).toBeUndefined();
    expect((await sendChange("/api/x", "POST", { n: 1 })).before).toBe(true);
    expect((await sendChange("/api/x", "POST", { n: 1 }, { retry: true })).before).toBe(true);
    /* its answer given to a press just after it */
    expect((await sendChange("/api/x", "POST", { n: 1 })).before).toBe(true);
    later();
    expect((await sendChange("/api/x", "POST", { n: 1 })).before).toBeUndefined();
  });

  it("asked anew: the same words with a new key, also right after an answer, and lost that one is kept", async () => {
    answers = ["lost"];
    await sendChange("/api/x", "POST", { n: 1 });
    await sendChange("/api/x", "POST", { n: 1 });
    answers = ["lost"];
    await sendChange("/api/x", "POST", { n: 1 }, { anew: true });
    await sendChange("/api/x", "POST", { n: 1 });
    const [a, b, c, d] = keys();
    expect([b, d]).toEqual([a, c]);
    expect(c).not.toBe(a);
  });

  it("a change of the store: another discount code is another change, a password still is not", async () => {
    const at = "/api/store/change/discounts/1";
    answers = ["lost", "lost", "lost"];
    for (const [code, password] of [["A10", "x"], ["B20", "x"], ["B20", "y"]]) await sendChange(at, "POST", { code, password });
    const [a, b, c] = keys();
    expect(b).not.toBe(a);
    expect(c).toBe(b);
  });

  it("no room in the browser: the key is still kept by the page", async () => {
    const full = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("full"); });
    answers = ["lost"];
    for (let i = 0; i < 2; i++) await sendChange("/api/x", "POST", { n: 1 });
    full.mockRestore();
    expect(keys()[1]).toBe(keys()[0]);
  });

  it("words and passwords are never kept in the browser; a password typed again is the same request", async () => {
    answers = ["lost"];
    await sendChange("/api/x", "POST", { name: "Sara Khaled", myPassword: "Secret-1!" });
    const first = kept.get("bastah-sending")!;
    expect(first).not.toMatch(/Sara|Secret/);
    await sendChange("/api/x", "POST", { name: "Sara Khaled", myPassword: "Secret-2!" });
    expect(keys()[1]).toBe(keys()[0]);
    expect(JSON.parse(kept.get("bastah-sending")!)).toEqual({});
  });

  it("something that counts by itself (`fresh`) goes each time, with no key", async () => {
    await Promise.all([sendChange("/api/seen", "POST", {}, { fresh: true }), sendChange("/api/seen", "POST", {}, { fresh: true })]);
    expect(keys()).toEqual([null, null]);
  });
});

it("a new password with its wrong current one corrected, after a lost answer: the same request, and neither is kept here", async () => {
  answers = ["lost"];
  await sendChange("/api/account/password", "POST", { current: "typo-Secret1", next: "New-Secret1" });
  expect(JSON.stringify([...kept])).not.toMatch(/Secret1/);
  await sendChange("/api/account/password", "POST", { current: "right-Secret1", next: "New-Secret1" });
  expect(new Set(keys()).size).toBe(1);
  /* elsewhere those two words are what is changed */
  answers = ["lost"];
  await sendChange("/api/x", "POST", { next: "a" });
  await sendChange("/api/x", "POST", { next: "b" });
  expect(keys()[3]).not.toBe(keys()[2]);
});
