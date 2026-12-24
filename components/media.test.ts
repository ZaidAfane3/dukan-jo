/* A store's pictures and its page background on their way to Bastah's server (media.ts), and the background's file while it
   waits in this browser (storefront/mediaStore.ts), on a small stand-in for the browser's file store. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => false, signedInAs: () => "a@b.co" }));
/* a moving GIF is sent as it is, so no canvas is needed */
vi.mock("./safe", async (real) => ({ ...(await real<typeof import("./safe")>()), checkImage: async () => ({ kind: "gif", w: 9, h: 9, animated: true }) }));
const { keepNewPicture, sendBackground, sendNewPicture } = await import("./media");
const { pictureLimitWords } = await import("./mediaRules");
const { FILE_TIMEOUT, merchantCall } = await import("./merchantApi");
const store = await import("./storefront/mediaStore");

const said: string[] = [];
const texts: Record<string, string> = {};
let answer: () => Response;
const url = `/media/${"a".repeat(24)}`;
const ok = () => new Response(JSON.stringify({ result: "ok", url }));
const limit = (result: string) => () => new Response(JSON.stringify({ result }), { status: 409 });
const picture = (s: string) => `data:image/gif;base64,${btoa(s)}`;

/* the browser's file store: get, put, count, delete and getAllKeys, answered a moment later */
const kept = new Map<string, unknown>();
let broken = false;
const later = (result: unknown) => {
  const r: { result?: unknown; onsuccess?: () => void; onerror?: () => void } = { result };
  queueMicrotask(() => (broken ? r.onerror : r.onsuccess)?.());
  return r;
};
const files = {
  get: (k: string) => later(kept.get(k)),
  put: (v: unknown, k: string) => later(void kept.set(k, v)),
  count: (k: string) => later(kept.has(k) ? 1 : 0),
  delete: (k: string) => later(void kept.delete(k)),
  getAllKeys: () => later([...kept.keys()]),
};

beforeEach(() => {
  said.length = 0;
  kept.clear();
  for (const k of Object.keys(texts)) delete texts[k];
  broken = false;
  vi.stubGlobal("window", { dispatchEvent: (e: CustomEvent) => said.push(e.detail.what), location: { pathname: "/products", search: "" }, localStorage: texts, sessionStorage: {} });
  vi.stubGlobal("fetch", vi.fn(async () => answer()));
  vi.stubGlobal("indexedDB", { open: () => later({ transaction: () => ({ objectStore: () => files }), close: () => {} }) });
  /* the only designer open */
  vi.stubGlobal("navigator", { locks: { request: async (_n: string, o: object, fn: (l: object) => unknown) => ("ifAvailable" in o ? fn({}) : undefined) } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each(["full", "day"] as const)("no room (%s): a new picture is told to the form, and taken once there is room", async (why) => {
  const p = picture(`new-${why}`);
  answer = limit(why);
  expect(await keepNewPicture(p, "product")).toEqual({ problem: why });
  expect(said).toEqual([]);
  answer = () => new Response("{}", { status: 503 });
  expect(await keepNewPicture(p, "product")).toEqual({ url: p });
  answer = ok;
  expect(await keepNewPicture(p, "product")).toEqual({ url });
  answer = limit(why);
  expect(await keepNewPicture(p, "product")).toEqual({ url });
  for (const l of ["ar", "en"] as const) expect(pictureLimitWords[l][why]).toMatch(/^[^\u2013\u2014]{20,}$/);
});

it("where only an address can be kept, whatever stopped it is told, and it is sent again after", async () => {
  const p = picture("address");
  answer = () => { throw new TypeError("Failed to fetch"); };
  expect(await sendNewPicture(p, "logo")).toEqual({ problem: "offline" });
  answer = limit("full");
  expect(await sendNewPicture(p, "logo")).toEqual({ problem: "full" });
  answer = ok;
  expect(await sendNewPicture(p, "logo")).toEqual({ url });
  expect(await sendNewPicture(url, "logo")).toEqual({ url });
  expect(said).toEqual([]);
});

describe("a page background waiting in this browser", () => {
  const DAY = 86_400_000;
  const id = (days: number, n = 1) => `bg-${(Date.now() - days * DAY).toString(36)}${n}`;

  it("goes once it can; gone only when its file is known to be", async () => {
    const bg = id(0);
    await store.putMedia(bg, new Blob(["x"]));
    answer = limit("day");
    expect(await sendBackground(bg)).toEqual({ waits: "day" });
    answer = () => new Response("{}", { status: 503 });
    expect(await sendBackground(bg)).toEqual({ waits: "later" });
    answer = ok;
    expect(await sendBackground(bg)).toEqual({ url });
    await store.deleteMedia(bg);
    expect(await sendBackground(bg)).toEqual({ waits: "gone" });
    broken = true;
    expect(await sendBackground(bg)).toEqual({ waits: "later" });
    expect(said).toEqual([]);
  });

  it("the designer clears the old files nothing names; one his unsent work names stays, also after a log out", async () => {
    const [named, old, fresh] = [id(9, 1), id(9, 2), id(0.5, 3)];
    for (const k of [named, old, fresh, "photo-1", "bg-x"]) await store.putMedia(k, new Blob(["x"]));
    texts["bastah-unsent:a@b.co"] = JSON.stringify({ design: { media: named } });
    const close = store.holdDesignerFiles();
    await new Promise((r) => setTimeout(r, 30));
    close();
    expect([...kept.keys()]).toEqual([named, fresh, "photo-1", "bg-x"]);
  });
});

it("a file gets 120 seconds, anything else 15", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (_: string, o: { signal: AbortSignal }) => new Promise((_ok, no) => o.signal.addEventListener("abort", () => no(new Error("stopped")))));
  const ended: string[] = [];
  void merchantCall("/x", "POST", {}).then(() => ended.push("call"));
  void merchantCall("/y", "POST", {}, { wait: FILE_TIMEOUT }).then(() => ended.push("file"));
  await vi.advanceTimersByTimeAsync(15_100);
  expect(ended).toEqual(["call"]);
  await vi.advanceTimersByTimeAsync(100_000);
  expect(ended).toEqual(["call"]);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(ended).toEqual(["call", "file"]);
});
