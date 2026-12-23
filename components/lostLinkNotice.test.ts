/* A store link another store took in the same second (app/api/store PUT "refused" slug-taken beside a save it kept): the
   browser takes the setup back without it and says so in the words of a link refused before the save. */
import { beforeEach, describe, expect, it, vi } from "vitest";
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
class FakeStorageEvent extends Event {
  key: string | null;
  constructor(type: string, init?: { key?: string }) {
    super(type);
    this.key = init?.key ?? null;
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/onboarding") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

const setup = (slug: string) => JSON.stringify({ name: "A", slug, done: [true, true, true] });
let kept = "";
const sent: Record<string, string>[] = [];
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  if (url !== "/api/store") return new Response("{}", { status: 200 });
  sent.push((JSON.parse(o?.body ?? "{}") as { set: Record<string, string> }).set);
  return new Response(JSON.stringify({ result: "ok", rewritten: { "seen-setup": kept }, versions: { "seen-setup": "v2" }, refused: { "seen-setup": { result: "slug-taken" } } }), { status: 200 });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { SAVE_REFUSED, saveNow, sendNow } = await import("./serverSync");
const { words } = await import("./SaveNotice");
installAccounts();
signInAs(ME);

const said: string[] = [];
let told = 0;
win.addEventListener(SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));
win.addEventListener("seen-setup", () => told++);

describe("a link lost to another store in the same second", () => {
  beforeEach(() => {
    said.length = sent.length = told = 0;
  });
  for (const had of ["", "old-link"])
    it(`the setup page's save: said once, the setup keeps ${had || "no link"}, nothing is sent again`, async () => {
      kept = setup(had);
      localStorage.setItem("seen-setup", setup("lost-link"));
      expect(await sendNow()).toBe("refused");
      expect(said).toEqual(["slug-taken"]);
      expect(words.ar["slug-taken"] && words.en["slug-taken"]).toBeTruthy();
      expect(localStorage.getItem("seen-setup")).toBe(kept);
      expect(told).toBe(1);
      await sendNow();
      expect(sent).toHaveLength(1);
    });
  it("the Store link page's save says it was not kept, so the page never shows the lost link as saved", async () => {
    kept = setup("old-link");
    localStorage.setItem("seen-setup", setup("lost-link"));
    expect(await saveNow("seen-setup", kept)).toBe(false);
    expect(said).toEqual(["slug-taken"]);
    expect(localStorage.getItem("seen-setup")).toBe(kept);
  });
  it("found by a save of something else: the setup in this browser is put right too", async () => {
    kept = setup("lost-link");
    localStorage.setItem("seen-setup", kept);
    await sendNow();
    said.length = 0;
    kept = setup("");
    localStorage.setItem("seen-example-list", "[]");
    await sendNow();
    expect(sent.at(-1)).not.toHaveProperty("seen-setup");
    expect(said).toEqual(["slug-taken"]);
    expect(localStorage.getItem("seen-setup")).toBe(kept);
  });
});
