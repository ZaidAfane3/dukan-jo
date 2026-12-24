/* The designer's draft beside the setup (Designer.tsx keepWork): Store identity goes to the setup one change at a time,
   and whatever became of a change, the draft opened again shows what he typed. */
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
const local = new FakeStorage();
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/design") });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: class extends Event {}, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
local.setItem("bastah-account", "a@x.com");

/* the server's setup, and what becomes of a change: kept, refused, or no answer (kept or not) */
let saved: Record<string, unknown>;
type Mode = "up" | "refuse" | "down" | "lost";
let mode: Mode = "up";
/* ... and of the ones after it */
let after: Mode | null = null;
let sent: Record<string, unknown>[] = [];
let rev = 0;
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  if (url.startsWith("/api/store/kinds")) return json(200, { result: "ok", rev, values: { setup: saved }, versions: { setup: `v${rev}` } });
  if (!url.startsWith("/api/store/change/setup")) return json(200, { result: "ok" });
  const [op] = (JSON.parse(o!.body!) as { do: { was: Record<string, unknown>; set: Record<string, unknown> }[] }).do;
  sent.push(op.set);
  const how = mode;
  if (after) mode = after;
  if (how === "down") throw new Error("offline");
  if (how === "refuse") return json(400, { result: "invalid" });
  if (Object.keys(op.was).some((k) => JSON.stringify(op.was[k] ?? "") !== JSON.stringify(saved[k] ?? "") && JSON.stringify(op.set[k]) !== JSON.stringify(saved[k]))) return json(409, { result: "changed", rev, values: { setup: saved }, versions: { setup: `v${rev}` } });
  saved = { ...saved, ...op.set };
  rev++;
  if (how === "lost") throw new Error("lost");
  return json(200, { result: "ok", rev, values: { setup: saved }, versions: { setup: { from: `v${rev - 1}`, to: `v${rev}` } } });
});

const { installAccounts, signInAs } = await import("../demoSandbox");
installAccounts();
signInAs("a@x.com");
const { draftAfterSave, identityFromDraft, keepWorkAndTheme, setupFrom, setupSent, workLeft } = await import("./Designer");
const { defaultConfig } = await import("../storefront/config");
const { kindNow, reload } = await import("../store/memory");
const { readKind } = await import("../store/kinds");

const id = (name: string) => ({ name, description: "", descriptionEn: "", color: "#ae72ff", phone: "791234567" });
const keep = (name: string) => expect(keepWorkAndTheme({ config: defaultConfig, identity: id(name) }, false)).toBe(true);
/** The name shown when the designer opens again, with the setup as the server has it now */
const again = async (now: Record<string, unknown> = saved) => {
  const draft = JSON.parse(localStorage.getItem("seen-design-draft") ?? "null") as { identity: Parameters<typeof identityFromDraft>[0] } | null;
  return identityFromDraft(draft?.identity, id(String(now.name))).name;
};

beforeEach(async () => {
  await setupSent();
  localStorage.removeItem("seen-design-draft");
  mode = "up";
  after = null;
  saved = JSON.parse(JSON.stringify(readKind("setup", JSON.stringify({ name: "Olive", phone: "0791234567", pays: ["cash"] }))));
  rev++;
  await reload(["setup"]);
  setupFrom(kindNow("setup"));
  sent = [];
});

describe("a name typed in the designer of a store not live yet", () => {
  it("goes to the setup alone, and a name set there since is the one shown", async () => {
    keep("Green");
    expect(await setupSent()).toMatchObject({ result: "ok" });
    expect(sent).toEqual([{ name: "Green" }]);
    expect(await again()).toBe("Green");
    expect(await again({ name: "Set since" })).toBe("Set since");
  });

  it.each(["refuse", "down"] as const)("not kept (%s): said, still in the draft, and sent again by the next one", async (how) => {
    mode = how;
    keep("Green");
    expect((await setupSent())!.result).toBe(how === "down" ? "offline" : "refused");
    expect([saved.name, await again()]).toEqual(["Olive", "Green"]);
    mode = "up";
    sent = [];
    keep("Green");
    expect(await setupSent()).toMatchObject({ result: "ok" });
    expect([sent, saved.name, await again()]).toEqual([[{ name: "Green" }], "Green", "Green"]);
  });

  it("kept though its answer was lost: the draft opens on it, whichever of the two the setup has", async () => {
    mode = "lost";
    keep("Green");
    await setupSent();
    expect(saved.name).toBe("Green");
    expect([await again(), await again({ name: "Olive" })]).toEqual(["Green", "Green"]);
  });

  it("two in a row, the second not kept: the last words are the ones shown", async () => {
    after = "refuse";
    keep("Green");
    keep("Greener");
    /* before any answer: over either of them, or the one before both */
    expect([await again({ name: "Olive" }), await again({ name: "Green" }), await again({ name: "Greener" })]).toEqual(["Greener", "Greener", "Greener"]);
    expect(await setupSent()).toMatchObject({ result: "refused" });
    expect([saved.name, await again()]).toEqual(["Green", "Greener"]);
  });

  it("a name too short is never sent, and waits in the draft", async () => {
    keep("G");
    expect(setupSent()).toBeNull();
    expect([sent, await again()]).toEqual([[], "G"]);
  });

  it("changed on the setup page meanwhile: not written over", async () => {
    saved = { ...saved, name: "Theirs" };
    rev++;
    keep("Green");
    expect(await setupSent()).toEqual({ result: "changed" });
    expect(saved.name).toBe("Theirs");
  });
});

describe("the name and the design saved on a live store, the name still on its way", () => {
  const DRAFT = "seen-design-draft";
  const left = () => JSON.parse(localStorage.getItem(DRAFT) ?? "null");
  const store = (background: string) => ({ config: { ...defaultConfig, theme: { ...defaultConfig.theme, background } }, identity: id(String(saved.name)) });
  /* the change is on its way, then what the Save does with the draft */
  const save = () => {
    keep("Green");
    draftAfterSave(id("Green"));
  };

  it("both kept: the draft goes", async () => {
    save();
    expect(left().config).toBeUndefined();
    await setupSent();
    expect(left()).toBeNull();
  });

  it("the design refused meanwhile: it stays in the draft when the name is kept", async () => {
    save();
    /* as serverSync.ts keepRefusedDesign puts it there */
    const refused = store("#123456").config;
    localStorage.setItem(DRAFT, JSON.stringify({ ...left(), config: refused }));
    await setupSent();
    expect(saved.name).toBe("Green");
    expect(left().config).toEqual(refused);
    expect(workLeft(store("#ffffff"))?.identity.name).toBe("Green");
  });

  it.each(["lost", "down"] as const)("the page closed before the answer (%s): opened later on the store's design as it is then, with only a name that was not kept", async (how) => {
    mode = how;
    save();
    await setupSent();
    expect(left()).not.toBeNull();
    const now = store("#abcdef");
    const back = workLeft(now);
    if (how === "lost") return expect([back, left()]).toEqual([null, null]);
    expect(back).toEqual({ config: now.config, identity: { ...now.identity, name: "Green" } });
  });
});
