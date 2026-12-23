/* A page background that could not be sent yet (offline, the day's limit, no room): its only copy is in the browser he
   chose it in. Another device never takes it off the design, and a log out never loses it. On a small stand-in for the
   browser's file store. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => false, signedInAs: () => "a@b.co" }));

/* one browser's file store: open, get, put, count, delete and getAllKeys, answered a moment later */
function browser() {
  const kept = new Map<string, unknown>();
  const later = (r: { result?: unknown; onsuccess?: () => void }, result: unknown) => {
    r.result = result;
    queueMicrotask(() => r.onsuccess?.());
    return r;
  };
  const store = {
    get: (k: string) => later({}, kept.get(k)),
    put: (v: unknown, k: string) => later({}, void kept.set(k, v)),
    count: (k: string) => later({}, kept.has(k) ? 1 : 0),
    delete: (k: string) => later({}, void kept.delete(k)),
    getAllKeys: () => later({}, [...kept.keys()]),
  };
  const db = { transaction: () => ({ objectStore: () => store }), close: () => {} };
  return { kept, indexedDB: { open: () => later({}, db) } };
}
const inBrowser = (b: ReturnType<typeof browser>) => vi.stubGlobal("indexedDB", b.indexedDB);
const old = () => `bg-${(Date.now() - 9 * 86_400_000).toString(36)}1`;
const design = (id: string) => JSON.stringify({ pageBackground: { kind: "video", media: id, name: "x.mp4", size: 9, veil: 70 } });
/* an MP4's first bytes are enough: what matters is the server's answer */
let answer: () => Promise<Response> = async () => new Response("{}", { status: 503 });
const said: string[] = [];

vi.mock("./safe", async (real) => ({ ...(await real<typeof import("./safe")>()), checkImage: async () => ({ kind: "mp4", w: 0, h: 0, animated: false }) }));
const { onlyElsewhere, picturesOutOf } = await import("./media");
const store = await import("./storefront/mediaStore");

beforeEach(() => {
  said.length = 0;
  vi.stubGlobal("window", { dispatchEvent: (e: CustomEvent) => said.push(e.detail), location: { pathname: "/design", search: "" }, localStorage: {}, sessionStorage: {} });
  vi.stubGlobal("fetch", vi.fn(() => answer()));
  /* the only designer open */
  vi.stubGlobal("navigator", { locks: { request: async (_n: string, o: object, fn: (l: object) => unknown) => ("ifAvailable" in o ? fn({}) : undefined) } });
});
afterEach(() => vi.unstubAllGlobals());
const openDesigner = async () => {
  const close = store.holdDesignerFiles();
  await new Promise((r) => setTimeout(r, 30));
  close();
};

it("another device leaves the background it never held, says nothing and has nothing to send", async () => {
  inBrowser(browser());
  const v = design(old());
  expect(await picturesOutOf("seen-storefront", v)).toBe(v);
  expect(said).toEqual([]);
  expect(await onlyElsewhere(v)).toBe(true);
  expect(await store.mediaHere("bg-mabc12340")).toBe("elsewhere");
});

it("the browser that held the file: sent when it can be; gone only once it was here", async () => {
  inBrowser(browser());
  const id = old();
  await store.putMedia(id, new Blob(["x"]));
  answer = async () => new Response("{}", { status: 503 });
  expect(await picturesOutOf("seen-storefront", design(id))).toBe(design(id));
  expect(await onlyElsewhere(design(id))).toBe(false);
  const url = `/media/${"a".repeat(24)}`;
  answer = async () => new Response(JSON.stringify({ result: "ok", url }));
  expect(JSON.parse(await picturesOutOf("seen-storefront", design(id))).pageBackground.media).toBe(url);
  const lost = `${id}2`;
  await store.putMedia(lost, new Blob(["x"]));
  await store.deleteMedia(lost);
  expect(JSON.parse(await picturesOutOf("seen-storefront", design(lost))).pageBackground.kind).toBe("none");
  expect(said).toEqual(["background-gone"]);
});

it("after a log out (nothing here names it) a file the server never got stays; one it has is cleared", async () => {
  const b = browser();
  inBrowser(b);
  const id = old();
  await store.putMedia(id, new Blob(["x"]));
  answer = async () => new Response(JSON.stringify({ result: "day" }), { status: 409 });
  await picturesOutOf("seen-storefront", design(id));
  await openDesigner();
  expect(b.kept.has(id)).toBe(true);
  answer = async () => new Response(JSON.stringify({ result: "ok", url: `/media/${"b".repeat(24)}` }));
  await picturesOutOf("seen-storefront", design(id));
  await openDesigner();
  expect(b.kept.has(id)).toBe(false);
});
