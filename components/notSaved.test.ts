/* The "not saved" note goes once the same data is saved, whatever it was refused for, and stays while it is not, also
   when something else saves (23 Dec 2026). Before, it stayed on the screen after his next save went through. */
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
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/delivery") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

type Answer = { status?: number; body: Record<string, unknown> };
const ok: Answer = { body: { result: "ok" } };
let answer: (set: Record<string, string>) => Answer = () => ok;
vi.stubGlobal("fetch", async (url: string, o?: { body?: string }) => {
  /* the server is asked which link the store has */
  if (url.startsWith("/api/store?keys=seen-setup")) return new Response(JSON.stringify({ data: { "seen-setup": JSON.stringify(live) }, versions: {} }), { status: 200 });
  if (url === "/api/store/change/pause/main") return new Response(JSON.stringify({ result: "not-ready", missing: ["delivery"], why: {} }), { status: 409 });
  if (url !== "/api/store") return new Response("{}", { status: 200 });
  const a = answer((JSON.parse(o?.body ?? "{}") as { set: Record<string, string> }).set);
  return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { dropSaves, sendNow, storageFull, SAVE_REFUSED } = await import("./serverSync");
installAccounts();
signInAs(ME);

const gone: string[] = [];
win.addEventListener("bastah-save-put-right", (e) => gone.push((e as CustomEvent<string>).detail));
const said: string[] = [];
win.addEventListener(SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));

const put = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));
const save = async (key: string, v: unknown, a: Answer = ok) => {
  answer = () => a;
  put(key, v);
  return sendNow();
};
const seen = { mode: "seen", city: "Amman", address: "Street 1" };
const own = { mode: "own", name: "Ali", city: "Amman", address: "Street 1" };
const live = { name: "S", slug: "s", pickup: true, pays: ["cash"], shipping: seen };
const notReady = (key: string, value: unknown): Answer => ({ status: 409, body: { result: "not-ready", missing: ["delivery"], refused: { [key]: { result: "not-ready", missing: ["delivery"], value: value === null ? null : JSON.stringify(value) } } } });

describe("the note of a save the server refused", () => {
  beforeEach(async () => {
    dropSaves();
    win.location = new URL("https://x.test/delivery");
    await save("seen-setup", live);
    gone.length = said.length = 0;
  });

  it("not ready to sell: goes when his delivery is saved, not when his store's name is", async () => {
    expect(await save("seen-setup", { ...live, pickup: false, shipping: own }, notReady("seen-setup", live))).toBe("refused");
    expect(JSON.parse(localStorage.getItem("seen-setup")!)).toEqual(live);
    await save("seen-setup", { ...live, name: "New name" });
    await save("seen-example-list", [{ id: 1, name: "A" }]);
    expect(gone).toEqual([]);
    expect(await save("seen-setup", { ...live, name: "New name", shipping: own })).toBe("ok");
    expect(said).toEqual(["not-ready"]);
    expect(gone).toEqual(["not-ready"]);
  });

  it("not ready to sell: goes when he puts it back himself and saves on that page, not on another", async () => {
    await save("seen-setup", { ...live, pickup: false, shipping: own }, notReady("seen-setup", live));
    win.location = new URL("https://x.test/settings");
    expect(await save("seen-setup", live)).toBe("ok");
    expect(gone).toEqual([]);
    win.location = new URL("https://x.test/delivery");
    expect(await save("seen-setup", live)).toBe("ok");
    expect(gone).toEqual(["not-ready"]);
  });

  it("two things refused for the same reason: stays until both are saved", async () => {
    await save("seen-setup", { ...live, shipping: null, pickup: false }, notReady("seen-setup", live));
    await save("seen-storefront", { d: 1 }, notReady("seen-storefront", null));
    await save("seen-storefront", { d: 1 });
    expect(gone).toEqual([]);
    await save("seen-setup", { ...live, shipping: own });
    expect(gone).toEqual(["not-ready"]);
  });

  it("the store not opened as it can't sell: the switch says what is missing, no note comes, and one that is there stays", async () => {
    const { change } = await import("./store/memory");
    const open = () => change("pause", { on: true, ready: false }, { on: false, ready: false });
    expect(await open()).toMatchObject({ result: "refused", missing: ["delivery"] });
    expect(said).toEqual([]);
    await save("seen-setup", { ...live, shipping: null, pickup: false }, notReady("seen-setup", live));
    await open();
    expect([said, gone]).toEqual([["not-ready"], []]);
  });

  it("too big, or not valid: goes with the next save of it the server keeps", async () => {
    for (const [status, why] of [[413, "too-big"], [400, "invalid"]] as const) {
      gone.length = 0;
      await save("seen-example-list", [{ id: 1, t: why }], { status, body: { result: "x" } });
      await save("seen-example", [{ id: 1, t: why }]);
      expect(gone).toEqual([]);
      await save("seen-example-list", [{ id: 1, t: "short" + why }]);
      expect(gone).toEqual([why]);
    }
  });

  it("this browser was full: goes once the change is kept, not with an older one still on its way", async () => {
    answer = () => ok;
    put("seen-example-list", [{ id: 1, t: "older" }]);
    storageFull("seen-example-list");
    await sendNow();
    expect(gone).toEqual([]);
    await save("seen-example-list", [{ id: 1, t: "newer" }]);
    expect(gone).toEqual(["too-big"]);
  });

  it("the store link: not with the same save sent again without it, nor another change; with a new link", async () => {
    answer = (set) => (JSON.parse(set["seen-setup"] ?? "{}").slug === "taken" ? { status: 409, body: { result: "slug-taken" } } : ok);
    put("seen-setup", { ...live, slug: "taken" });
    await sendNow();
    expect(said).toContain("slug-taken");
    const back = JSON.parse(localStorage.getItem("seen-setup")!);
    expect(back.slug).not.toBe("taken");
    await save("seen-setup", { ...back, name: "Other" });
    expect(gone).toEqual([]);
    await save("seen-setup", { ...back, slug: "mine-now" });
    expect(gone).toEqual(["slug-taken"]);
  });

  it("over his plan: stays while the product is held back, goes once it is let in", async () => {
    const a = { id: 1, name: "A" };
    const b = { id: 2, name: "B" };
    const held = [a, { ...b, deletedAt: 5 }];
    await save("seen-products", [a, b], { body: { result: "ok", planHeld: { products: 1, limit: 1 }, rewritten: { "seen-products": JSON.stringify(held) } } });
    expect(said).toEqual(["plan-products"]);
    await save("seen-products", [{ ...a, name: "A2" }, held[1]]);
    expect(gone).toEqual([]);
    await save("seen-products", [{ ...a, name: "A2" }, b]);
    expect(gone).toEqual(["plan-products"]);
  });

  it("a paid theme: goes once his theme is saved", async () => {
    const free = { active: "", saved: [] };
    await save("seen-themes", { active: "misk", saved: [] }, { body: { result: "ok", refused: { "seen-themes": { result: "theme-not-bought", theme: "misk", value: JSON.stringify(free) } } } });
    await save("seen-setup", { ...live, name: "Z" });
    expect(gone).toEqual([]);
    await save("seen-themes", { active: "misk", saved: [] });
    expect(gone).toEqual(["theme-not-bought"]);
  });
});
