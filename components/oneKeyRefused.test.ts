/* One key at fault never takes the others of its request with it, nothing is called saved before the server has it, and
   the "not saved yet" note goes with the last change that waited. */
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
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/design") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

/* a small server: `big` keys are too long */
const db = new Map<string, string>();
let big = "";
let putDown = false;
let onPut: (() => void) | null = null;
const sent: string[][] = [];
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
vi.stubGlobal("fetch", async (url: string, o?: { method?: string; body?: string }) => {
  if (o?.method !== "PUT") return reply(200, { data: Object.fromEntries(db) });
  if (putDown) throw new Error("offline");
  const b = JSON.parse(o.body ?? "{}") as { set: Record<string, string>; remove: string[] };
  sent.push(Object.keys(b.set).sort());
  onPut?.();
  if (big && Object.hasOwn(b.set, big)) return reply(413, { result: "too-big", key: big });
  for (const [k, v] of Object.entries(b.set)) db.set(k, v);
  for (const k of b.remove) db.delete(k);
  return reply(200, { result: "ok" });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { DESIGN_KEPT, dropSaves, flushSaves, SAVE_REFUSED, SAVE_WAITING, sendNow } = await import("./serverSync");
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
const both = ["seen-example", "seen-storefront"];
const saveDesign = () => {
  localStorage.setItem("seen-storefront", '{"d":1}');
  localStorage.setItem("seen-example", '{"on":true}');
};

beforeEach(async () => {
  big = "";
  putDown = false;
  onPut = null;
  for (const k of both) localStorage.removeItem(k);
  await sendNow();
  dropSaves();
  db.clear();
  said.length = sent.length = designKept = 0;
});

describe("one key at fault in a request", () => {
  it("a design too big does not take another setting with it, and is kept once it fits", async () => {
    big = "seen-storefront";
    saveDesign();
    expect(await sendNow()).toBe("refused");
    expect(sent[0]).toEqual(both);
    expect([...db.keys()]).toEqual(["seen-example"]);
    expect(designKept).toBe(0);
    expect(said).toEqual(["design-too-big"]);
    big = "";
    saveDesign();
    localStorage.setItem("seen-storefront", '{"d":2}');
    expect(await sendNow()).toBe("ok");
    expect(db.get("seen-storefront")).toBe('{"d":2}');
    expect(designKept).toBe(1);
  });
  it("a refusal with no words of its own is still said", async () => {
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", async () => reply(403, { result: "forbidden" }));
    localStorage.setItem("seen-example", "7");
    expect(await sendNow()).toBe("refused");
    vi.stubGlobal("fetch", f);
    expect(said).toEqual(["invalid"]);
    expect(words.ar.invalid && words.en.invalid).toBeTruthy();
  });
});

describe("the note that changes are not saved yet", () => {
  it("goes when the quick save of a hidden tab took the last one, not before", async () => {
    putDown = true;
    localStorage.setItem("seen-example", "8");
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
});
