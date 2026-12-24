/* What his plan held back of a save (app/api/store PUT "planHeld") reaches the note on his page: from the server's raw
   answer to the words SaveNotice.tsx shows. The answer was read without it, so the page only said "Saved" (23 Dec 2026). */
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
const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: new FakeStorage(), location: new URL("https://x.test/products") });
const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
Object.assign(globalThis, { Storage: FakeStorage, StorageEvent: FakeStorageEvent, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: doc });
const ME = "a@x.com";
local.setItem("bastah-account", ME);

let reply: { status: number; body: Record<string, unknown> } = { status: 200, body: {} };
const asked: string[] = [];
vi.stubGlobal("fetch", async (url: string) => {
  asked.push(url);
  return new Response(JSON.stringify(url === "/api/store" ? reply.body : {}), { status: url === "/api/store" ? reply.status : 200 });
});

const { installAccounts, signInAs } = await import("./demoSandbox");
const { SAVE_REFUSED, sendNow, VIDEO_HELD } = await import("./serverSync");
const { joinPlan, PLAN_ASK, words } = await import("./SaveNotice");
const { dropUndos, offerUndo, undoShowing } = await import("./undo");
installAccounts();
signInAs(ME);

const said: string[] = [];
const shown: (string | null)[] = [];
win.addEventListener(SAVE_REFUSED, (e) => said.push((e as CustomEvent<string>).detail));
win.addEventListener("storage", (e) => shown.push((e as unknown as FakeStorageEvent).key));

let n = 0;
/* one save of `key`, answered with `body` */
const save = async (key: string, body: Record<string, unknown>, status = 200) => {
  reply = { status, body };
  localStorage.setItem(key, JSON.stringify([{ id: ++n }]));
  return sendNow();
};

describe("what the plan held back is said", () => {
  beforeEach(() => {
    said.length = shown.length = asked.length = 0;
  });
  for (const [kind, key, planHeld, why, about] of [
    ["products over the limit", "seen-products", { products: 1, limit: 3 }, "plan-products", "products"],
    ["a background video", "seen-storefront", { backgroundVideo: true }, "plan-video", "backgroundVideo"],
  ] as const)
    it(kind, async () => {
      /* the rest of the save was kept: the button says Saved, the note says what was not */
      expect(await save(key, { result: "ok", planHeld })).toBe("ok");
      expect(said).toEqual([why]);
      expect(words.en[why]).toBeTruthy();
      expect(words.ar[why]).toBeTruthy();
      expect(PLAN_ASK[why]).toBe(about);
      expect(shown).toContain(key);
      /* and his plan's numbers are read again */
      await vi.waitFor(() => expect(asked.some((u) => u.startsWith("/api/plan"))).toBe(true));
    });
  it("a next-order code: said by the Discounts page, with the way to ask for it", () => {
    expect([words.en["plan-next"], words.ar["plan-next"]].every(Boolean)).toBe(true);
    expect(PLAN_ASK["plan-next"]).toBe("nextOrder");
  });
  it("two or three things held are all said, each once", async () => {
    expect(await save("seen-products", { result: "ok", planHeld: { products: 2, limit: 3, backgroundVideo: true } })).toBe("ok");
    expect(said).toEqual(["plan-products", "plan-video"]);
    const all = ["plan-products", "plan-next", "plan-video"];
    expect([...all, "plan-next", "stale"].reduce<ReturnType<typeof joinPlan>>(joinPlan, [])).toEqual(all);
  });
  it("the open designer is given the design as the server kept it", async () => {
    const got: unknown[] = [];
    const on = (e: Event) => got.push((e as CustomEvent).detail);
    win.addEventListener(VIDEO_HELD, on);
    const kept = JSON.stringify({ pageBackground: { kind: "none" } });
    await save("seen-storefront", { result: "ok", planHeld: { backgroundVideo: true }, rewritten: { "seen-storefront": kept } });
    win.removeEventListener(VIDEO_HELD, on);
    expect(got).toEqual([{ sent: JSON.stringify([{ id: n }]), kept }]);
    expect(localStorage.getItem("seen-storefront")).toBe(kept);
  });
  it("the product that went to the bin is not also said saved; another product's undo stays", async () => {
    const kept = JSON.stringify([{ id: 7, deletedAt: 5 }, { id: 8 }]);
    const held = { result: "ok", planHeld: { products: 1, limit: 1 }, rewritten: { "seen-products": kept } };
    const offer = (adds: number[]) => offerUndo({ scope: "products", label: () => "Saved", undo: () => true, adds });
    const send = (list: unknown[], body: Record<string, unknown>) => {
      reply = { status: 200, body };
      localStorage.setItem("seen-products", JSON.stringify(list));
      return sendNow();
    };
    const added = offer([7]);
    expect(await send([{ id: 7 }, { id: 8 }], held)).toBe("ok");
    expect(undoShowing(added)).toBe(false);
    const edited = offer([]);
    await send([{ id: 7 }, { id: 8, name: "b" }], held);
    expect(undoShowing(edited)).toBe(true);
    /* room again: a restored product keeps its undo */
    const back = offer([7]);
    await send([{ id: 7 }, { id: 8, name: "c" }], { result: "ok" });
    expect(undoShowing(back)).toBe(true);
    dropUndos("products");
  });
  it("a save with nothing held says nothing; a refused one is still refused", async () => {
    expect(await save("seen-products", { result: "ok" })).toBe("ok");
    expect(said).toEqual([]);
    expect(await save("seen-products", { result: "invalid" }, 400)).toBe("refused");
    expect(said).toEqual(["invalid"]);
  });
});
