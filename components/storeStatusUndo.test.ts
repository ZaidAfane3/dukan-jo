/* Undoing a pause or an opening says why it can't: no connection (it can be tried again), refused, or really changed
   somewhere else. And saveNow answers its callers true or false as before, whatever the reason. */
import { beforeEach, describe, expect, it, vi } from "vitest";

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
local.setItem("bastah-account", "a@x.com");

const KEY = "seen-maintenance";
const state = (on: boolean) => JSON.stringify({ on, message: { en: "", ar: "" } });
let theirs = "";
let mode: "up" | "down" | "busy" | "refuse" | "stale" | "lost" = "up";
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
vi.stubGlobal("fetch", async (_url: string, o?: { method?: string; body?: string }) => {
  if (mode === "down") throw new Error("offline");
  if (o?.method !== "PUT") return reply(200, { data: { [KEY]: theirs }, versions: { [KEY]: "v9" } });
  if (mode === "busy") return reply(503, { result: "busy" });
  if (mode === "refuse") return reply(409, { result: "not-ready", refused: { [KEY]: { result: "not-ready", value: theirs } } });
  if (mode === "stale") return reply(200, { result: "ok", stale: { [KEY]: { v: "v9", value: theirs } } });
  const b = JSON.parse(o.body ?? "{}") as { set: Record<string, string> };
  if (b.set[KEY]) theirs = b.set[KEY];
  if (mode === "lost") throw new Error("timed out");
  return reply(200, { result: "ok", versions: { [KEY]: "v2" } });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { dropSaves, saveNow, saveNowWhy } = await import("./serverSync");
const { undoStatus } = await import("./StoreStatus");
const { loadMaintenance } = await import("./maintenance");
const { offerUndo, runUndo, undoShowing } = await import("./undo");
installAccounts();
signInAs("a@x.com");

/* paused, here and on the server */
beforeEach(() => {
  mode = "up";
  theirs = state(true);
  localStorage.setItem(KEY, theirs);
  dropSaves();
});

describe("undoing a pause", () => {
  it("opens the store again", async () => {
    expect(await undoStatus(true)).toBe(true);
    expect(JSON.parse(theirs).on).toBe(false);
  });
  for (const no of ["down", "busy"] as const)
    it(`${no}: said as no connection, still paused, and it works once the server answers`, async () => {
      const id = offerUndo({ label: () => "x", scope: "store-status", undo: () => undoStatus(true) });
      mode = no;
      expect(await runUndo(id)).toBe(false);
      expect(undoShowing(id)).toBe(true);
      expect(loadMaintenance().on).toBe(true);
      mode = "up";
      expect(await runUndo(id)).toBe(true);
      expect(JSON.parse(theirs).on).toBe(false);
    });
  it("refused: said as refused, still paused", async () => {
    mode = "refuse";
    expect(await undoStatus(true)).toBe("refused");
    expect(loadMaintenance().on).toBe(true);
  });
  it("switched since, here or on another device: said as changed", async () => {
    localStorage.setItem(KEY, state(false));
    dropSaves();
    expect(await undoStatus(true)).toBe(false);
    localStorage.setItem(KEY, state(true));
    dropSaves();
    mode = "stale";
    theirs = JSON.stringify({ on: true, message: { en: "", ar: "" }, ready: true });
    expect(await undoStatus(true)).toBe(false);
    expect(loadMaintenance().on).toBe(true);
  });
  it("kept, but its answer was lost: undone", async () => {
    mode = "lost";
    expect(await undoStatus(true)).toBe(true);
    expect(loadMaintenance().on).toBe(false);
  });
});

describe("saveNow's callers", () => {
  it.each([
    ["up", "ok", true],
    ["down", "offline", false],
    ["busy", "offline", false],
    ["refuse", "refused", false],
    ["stale", "changed", true],
  ] as const)("%s: %s, and saveNow answers %s", async (m, why, took) => {
    for (const run of [saveNowWhy, saveNow]) {
      localStorage.setItem(KEY, state(false));
      mode = m;
      expect(await run(KEY, state(true))).toBe(run === saveNow ? took : why);
      mode = "up";
      theirs = state(true);
      localStorage.setItem(KEY, theirs);
      dropSaves();
    }
  });
});
