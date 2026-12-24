/* Undoing a pause or an opening says why it can't: no connection (it can be tried again), refused, or really changed
   somewhere else. And saveNow answers its callers true or false as before, whatever the reason. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Change } from "./store/apply";
import "./oldEngineKeys";

class FakeStorage {
  kept = new Map<string, string>();
  get length() {
    return this.kept.size;
  }
  key(i: number) {
    return [...this.kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.kept.set(k, String(v));
  }
  removeItem(k: string) {
    this.kept.delete(k);
  }
}
class FakeStorageEvent extends Event {}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/dashboard") });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });

/* the server's store: open or closed, with the number of its last change, and one value of the whole-copy save */
const KEY = "seen-example";
let server = { on: true, rev: 1 };
let theirs = "";
let sent: Change[] = [];
let mode: "up" | "down" | "busy" | "refuse" | "stale" | "lost" = "up";
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
/* `was`: open or closed before a change */
const now = (was = server.on) => ({ result: "ok", rev: server.rev, versions: { pause: { from: `${was}`, to: `${server.on}` } }, values: { pause: { on: server.on, ready: false } } });
vi.stubGlobal("fetch", async (url: string, o?: { method?: string; body?: string }) => {
  if (mode === "down") throw new Error("offline");
  if (url.startsWith("/api/store/kinds?of=")) return reply(200, { ...now(), versions: { pause: `${server.on}` } });
  if (url === "/api/store/change/pause/main" && o?.method === "POST") {
    const [c] = (JSON.parse(o.body ?? "{}") as { do: Change<"pause">[] }).do;
    sent.push(c);
    if (mode === "busy") return reply(503, { result: "busy" });
    if (mode === "refuse") return reply(409, { result: "not-ready", missing: ["pay"] });
    const was = server.on;
    if (server.on !== c.set.on) server = { on: !!c.set.on, rev: server.rev + 1 };
    if (mode === "lost") {
      mode = "up";
      throw new Error("timed out");
    }
    return reply(200, now(was));
  }
  if (!url.startsWith("/api/store?") && url !== "/api/store") throw new Error(`not asked for: ${url}`);
  if (o?.method !== "PUT") return reply(200, { data: { [KEY]: theirs }, versions: { [KEY]: "v9" } });
  if (mode === "busy") return reply(503, { result: "busy" });
  if (mode === "refuse") return reply(409, { result: "not-ready", refused: { [KEY]: { result: "not-ready", value: theirs } } });
  if (mode === "stale") return reply(200, { result: "ok", stale: { [KEY]: { v: "v9", value: theirs } } });
  const b = JSON.parse(o.body ?? "{}") as { set: Record<string, string> };
  if (b.set[KEY]) theirs = b.set[KEY];
  return reply(200, { result: "ok", versions: { [KEY]: "v2" } });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { dropSaves, saveNow, saveNowWhy } = await import("./serverSync");
const { undoStatus } = await import("./StoreStatus");
const { change, kindNow, ready, reload } = await import("./store/memory");
const { offerUndo, runUndo, undoShowing } = await import("./undo");
installAccounts();

/* paused, on the server and as this page knows it. Another merchant each time, so nothing waits from the test before */
let n = 0;
beforeEach(async () => {
  mode = "up";
  server = { on: true, rev: 1 };
  signInAs(`a${++n}@x.com`);
  await ready("pause");
  sent = [];
});

describe("undoing a pause", () => {
  it("opens the store again, with one change", async () => {
    expect(await undoStatus(true)).toBe(true);
    expect(server.on).toBe(false);
    expect(kindNow("pause")?.on).toBe(false);
    expect(sent).toEqual([{ op: "set", kind: "pause", id: "main", was: { on: true }, set: { on: false } }]);
  });
  for (const [no, says] of [["down", "offline"], ["busy", "failed"]] as const)
    it(`${no}: said as ${says}, still paused, and it works once the server answers`, async () => {
      const id = offerUndo({ label: () => "x", scope: "store-status", undo: () => undoStatus(true) });
      mode = no;
      expect(await undoStatus(true)).toBe(says);
      expect(await runUndo(id)).toBe(false);
      expect(undoShowing(id)).toBe(true);
      expect(kindNow("pause")?.on).toBe(true);
      expect(server.on).toBe(true);
      mode = "up";
      expect(await runUndo(id)).toBe(true);
      expect(server.on).toBe(false);
      expect(kindNow("pause")?.on).toBe(false);
    });
  it("refused: said as refused, still paused", async () => {
    mode = "refuse";
    expect(await undoStatus(true)).toBe("refused");
    expect(kindNow("pause")?.on).toBe(true);
    expect(server.on).toBe(true);
  });
  it("switched since, here or elsewhere and read since: said as changed, and nothing is sent", async () => {
    expect((await change("pause", { on: true, ready: false }, { on: false, ready: false })).result).toBe("ok");
    sent = [];
    expect(await undoStatus(true)).toBe(false);
    server = { on: true, rev: 5 };
    await reload();
    expect(await undoStatus(false)).toBe(false);
    expect(sent).toEqual([]);
    expect(server.on).toBe(true);
  });
  /* the switch has two sides only: one changed elsewhere is already where the Undo puts it */
  it("opened elsewhere and not known here: it is open, as he asked, and nothing changes on the server", async () => {
    server = { on: false, rev: 5 };
    expect(kindNow("pause")?.on).toBe(true);
    expect(await undoStatus(true)).toBe(true);
    expect(server).toEqual({ on: false, rev: 5 });
    expect(kindNow("pause")?.on).toBe(false);
  });
  it("kept, but its answer was lost: sent once more the same, and undone", async () => {
    mode = "lost";
    expect(await undoStatus(true)).toBe(true);
    expect(kindNow("pause")?.on).toBe(false);
    expect(sent).toEqual([sent[0], sent[0]]);
    expect(server.rev).toBe(2);
  });
});

describe("saveNow's callers", () => {
  const value = (amount: number) => JSON.stringify({ on: true, amount });
  it.each([
    ["up", "ok", true],
    ["down", "offline", false],
    ["busy", "offline", false],
    ["refuse", "refused", false],
    ["stale", "changed", true],
  ] as const)("%s: %s, and saveNow answers %s", async (m, why, took) => {
    for (const run of [saveNowWhy, saveNow]) {
      theirs = value(10);
      localStorage.setItem(KEY, theirs);
      dropSaves();
      localStorage.setItem(KEY, value(20));
      mode = m;
      expect(await run(KEY, value(10))).toBe(run === saveNow ? took : why);
      mode = "up";
      dropSaves();
    }
  });
});
