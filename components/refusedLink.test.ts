/* A save refused whole for the store link its setup names (app/api/store PUT 409 "slug-taken" / "slug-reserved"): what
   was saved beside it (the design, his free delivery) goes again in one request with the corrected setup, nothing
   is called saved before the server has it, and it always ends. Also the "not saved yet" note after a quick save, and
   one key at fault never taking the others of its request with it. */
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
class FakeStorageEvent extends Event {
  key: string | null;
  constructor(type: string, init?: { key?: string }) {
    super(type);
    this.key = init?.key ?? null;
  }
}
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/design") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

const setup = (slug: string, name = "A") => JSON.stringify({ name, slug, done: [true, true, true] });
/* a small server: `bad` links are refused, `big` keys too long, the store asks a setup before its first design */
const db = new Map<string, string>();
const bad = new Set<string>();
let big = "";
let putDown = false;
let getDown = false;
let onPut: (() => void) | null = null;
const sent: string[][] = [];
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
vi.stubGlobal("fetch", async (url: string, o?: { method?: string; body?: string }) => {
  if (o?.method !== "PUT") {
    if (getDown) throw new Error("offline");
    return reply(200, { data: Object.fromEntries(db) });
  }
  if (putDown) throw new Error("offline");
  const b = JSON.parse(o.body ?? "{}") as { set: Record<string, string>; remove: string[] };
  sent.push(Object.keys(b.set).sort());
  onPut?.();
  const slug = b.set["seen-setup"] ? (JSON.parse(b.set["seen-setup"]) as { slug: string }).slug : "";
  if (bad.has(slug)) return reply(409, { result: "slug-taken" });
  if (big && Object.hasOwn(b.set, big)) return reply(413, { result: "too-big", key: big });
  if (b.set["seen-storefront"] && !b.set["seen-setup"] && !db.has("seen-setup")) return reply(409, { result: "not-ready", refused: { "seen-storefront": { result: "not-ready", value: null } } });
  for (const [k, v] of Object.entries(b.set)) db.set(k, v);
  for (const k of b.remove) db.delete(k);
  return reply(200, { result: "ok" });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { DESIGN_KEPT, dropSaves, flushSaves, SAVE_REFUSED, SAVE_WAITING, saveNow, sendNow, waitingKeys } = await import("./serverSync");
const { words } = await import("./SaveNotice");
installAccounts();
signInAs(ME);

const said: string[] = [];
let note = false;
/* the pages ask for the open or closed state again: the server closes the store at its first design */
let designKept = 0;
win.addEventListener(DESIGN_KEPT, () => designKept++);
win.addEventListener(SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));
win.addEventListener(SAVE_WAITING, (e) => (note = (e as CustomEvent<boolean>).detail));
const three = ["seen-freedelivery", "seen-setup", "seen-storefront"];
const saveDesign = (slug: string, design = '{"d":1}') => {
  localStorage.setItem("seen-setup", setup(slug));
  localStorage.setItem("seen-storefront", design);
  localStorage.setItem("seen-freedelivery", '{"on":true}');
};

beforeEach(async () => {
  bad.clear();
  big = "";
  putDown = getDown = false;
  onPut = null;
  for (const k of three) localStorage.removeItem(k);
  await sendNow();
  dropSaves();
  db.clear();
  said.length = sent.length = designKept = 0;
});

describe("a refused store link with a design beside it", () => {
  for (const had of ["", "old"])
    it(`keeps the design and the free delivery, sent together with ${had || "no"} link`, async () => {
      if (had) db.set("seen-setup", setup(had));
      bad.add("lost");
      saveDesign("lost");
      expect(await sendNow()).toBe("refused");
      expect(sent).toEqual([three, three]);
      expect(db.get("seen-storefront")).toBe('{"d":1}');
      expect(db.get("seen-freedelivery")).toBe('{"on":true}');
      expect(designKept).toBe(1);
      expect(db.get("seen-setup")).toBe(setup(had));
      expect(localStorage.getItem("seen-setup")).toBe(setup(had));
      expect(said).toEqual(["slug-taken"]);
      expect(waitingKeys().size).toBe(0);
      /* pressed again: nothing left to send, and it is true */
      expect(await sendNow()).toBe("ok");
      expect(sent).toHaveLength(2);
    });
  it("the designer's Save (no link on it) says saved, only once the server has the design", async () => {
    bad.add("lost");
    saveDesign("lost");
    expect(await sendNow({ linkAside: true })).toBe("ok");
    expect(db.has("seen-storefront")).toBe(true);
    expect(said).toEqual(["slug-taken"]);
  });
  it("the server's own link refused too: ends with no link, never an endless retry", async () => {
    db.set("seen-setup", setup("old"));
    bad.add("lost").add("old");
    saveDesign("lost");
    await sendNow();
    expect(sent).toEqual([three, three, three]);
    expect(db.get("seen-setup")).toBe(setup(""));
    expect(db.has("seen-storefront")).toBe(true);
    await new Promise((r) => setTimeout(r, 1_200));
    expect(sent).toHaveLength(3);
  });
  it("the server's link can't be asked: all wait, Save never says saved, and all go later", async () => {
    bad.add("lost");
    getDown = true;
    saveDesign("lost");
    expect(await sendNow({ linkAside: true })).toBe("waiting");
    expect([...waitingKeys()].sort()).toEqual(three);
    expect(await sendNow({ linkAside: true })).toBe("waiting");
    getDown = false;
    expect(await sendNow({ linkAside: true })).toBe("ok");
    expect([...db.keys()].sort()).toEqual(three);
    expect(note).toBe(false);
  });
  it("the setup changed while it went: the design goes with the newer setup", async () => {
    bad.add("lost");
    saveDesign("lost");
    onPut = () => {
      onPut = null;
      localStorage.setItem("seen-setup", setup("mine", "B"));
    };
    expect(await sendNow()).toBe("ok");
    expect(sent.at(-1)).toEqual(three);
    expect(db.get("seen-setup")).toBe(setup("mine", "B"));
    expect(db.get("seen-storefront")).toBe('{"d":1}');
  });
  it("the Store link page: the rest of a setup still waiting is not lost with the link", async () => {
    db.set("seen-setup", setup("old", "Before"));
    bad.add("lost");
    localStorage.setItem("seen-setup", setup("old", "New name"));
    const before = localStorage.getItem("seen-setup") as string;
    localStorage.setItem("seen-setup", setup("lost", "New name"));
    expect(await saveNow("seen-setup", before)).toBe(false);
    expect(localStorage.getItem("seen-setup")).toBe(setup("old", "New name"));
    expect(await sendNow()).toBe("ok");
    expect(db.get("seen-setup")).toBe(setup("old", "New name"));
  });
});

describe("one key at fault in a request", () => {
  it("a design too big does not take the setup and the free delivery with it", async () => {
    big = "seen-storefront";
    saveDesign("mine");
    expect(await sendNow()).toBe("refused");
    expect([...db.keys()].sort()).toEqual(["seen-freedelivery", "seen-setup"]);
    expect(designKept).toBe(0);
    expect(said).toEqual(["design-too-big"]);
  });
  it("a refusal with no words of its own is still said", async () => {
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", async () => reply(403, { result: "forbidden" }));
    localStorage.setItem("seen-ig-draft", "7");
    expect(await sendNow()).toBe("refused");
    vi.stubGlobal("fetch", f);
    expect(said).toEqual(["invalid"]);
    expect(words.ar.invalid && words.en.invalid).toBeTruthy();
  });
});

describe("the note that changes are not saved yet", () => {
  it("goes when the quick save of a hidden tab took the last one, not before", async () => {
    putDown = true;
    localStorage.setItem("seen-ig-draft", "8");
    expect(await sendNow()).toBe("waiting");
    expect(note).toBe(true);
    putDown = false;
    /* another change made while the quick save is on its way: still waiting */
    onPut = () => {
      onPut = null;
      localStorage.setItem("seen-design-draft", "X");
    };
    await flushSaves({ quick: true });
    expect(note).toBe(true);
    await flushSaves({ quick: true });
    expect(note).toBe(false);
    expect(await sendNow()).toBe("ok");
  });
  it("goes when one key sent on its own was the last one", async () => {
    putDown = true;
    localStorage.setItem("seen-freedelivery", '{"on":true}');
    await sendNow();
    expect(note).toBe(true);
    putDown = false;
    expect(await saveNow("seen-freedelivery", "")).toBe(true);
    expect(note).toBe(false);
  });
});
