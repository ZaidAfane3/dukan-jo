/* The setup's product step (setupProduct.ts setupProductSaver): the product and the setup's copy of it go in one request,
   and Save pressed again ("Try again" after a failed send, a second press, the step closed and opened again) updates the
   same product, never adds another. In a guest's store (store/backend.ts local). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guestStore } from "./guestFixture";

const kept = new Map<string, string>();
let full = false;
class FakeStorage {
  get length() {
    return kept.size;
  }
  key(i: number) {
    return [...kept.keys()][i] ?? null;
  }
  getItem(k: string) {
    return kept.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (full) throw new Error("full");
    kept.set(k, String(v));
  }
  removeItem(k: string) {
    kept.delete(k);
  }
}

const photo = "data:image/png;base64,iVBORw0KGgo=";
const mug = { kind: "standard" as const, name: "Mug", price: "5", quantity: 4, image: photo, description: "" };
const list = () => JSON.parse(guestStore().get("seen-products") ?? "[]") as { id: number; name: string; price: number; quantity: number }[];

/** The step just opened: the site's code read again, over what this browser keeps */
async function step() {
  vi.resetModules();
  const local = new FakeStorage();
  const win = Object.assign(new EventTarget(), { localStorage: local, sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, location: new URL("https://x.test/onboarding") });
  Object.assign(globalThis, { Storage: FakeStorage, localStorage: local, sessionStorage: win.sessionStorage, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }) });
  vi.stubGlobal("BroadcastChannel", undefined);
  const store = await import("./store/memory");
  await store.ready("products", "setup");
  const { setupProductNow, setupProductSaver } = await import("./setupProduct");
  const id = (r: { result: string; items?: { products?: { value: { id: number } | null }[] } }) => (r.result === "ok" ? r.items?.products?.[0]?.value?.id : r.result);
  return { store, now: setupProductNow, save: (opened: Parameters<typeof setupProductSaver>[0]) => {
    const go = setupProductSaver(opened);
    return async (p: Parameters<typeof go>[0], also: Parameters<typeof go>[1] = []) => id((await go(p, also)) as never);
  } };
}

beforeEach(() => {
  kept.clear();
  full = false;
});

describe("the setup's product step", () => {
  it("saved again, it stays one product", async () => {
    const save = (await step()).save(null);
    const id = await save(mug);
    expect(id).toEqual(expect.any(Number));
    await save(mug);
    expect(await save({ ...mug, name: "Big mug" })).toBe(id);
    expect(list().map((x) => [x.id, x.name])).toEqual([[id, "Big mug"]]);
  });

  it("the setup's copy goes with it, named by the product's id, and the step is done", async () => {
    const s = await step();
    const { ONE } = await import("./store/kinds");
    const id = await s.save(null)(mug, [{ op: "set", kind: "setup", id: ONE, was: { product: null }, set: { product: { kind: "standard", name: "Mug", price: "5", quantity: 4, image: "/media/aaaaaaaaaaaaaaaaaaaaaaaa" } } }]);
    expect(id).toEqual(expect.any(Number));
    const setup = s.store.kindNow("setup");
    expect(setup?.product).toMatchObject({ id, name: "Mug" });
    expect(setup?.done[3]).toBe(true);
  });

  it("a price changed and changed back is written back", async () => {
    const s = await step();
    const id = (await s.save(null)(mug)) as number;
    const save = s.save(s.now(id));
    await save({ ...mug, price: "6" });
    await save({ ...mug, price: "5" });
    expect(list().map((x) => x.price)).toEqual([5]);
  });

  it("closed after a failed send and opened again, it goes on with the same product", async () => {
    const first = await step();
    full = true;
    expect(await first.save(null)(mug)).not.toEqual(expect.any(Number));
    full = false;
    const id = (await first.save(null)(mug)) as number;
    const s = await step();
    await s.save(s.now(id))({ ...mug, name: "Cup" });
    expect(list().map((x) => [x.id, x.name])).toEqual([[id, "Cup"]]);
  });

  it("stock sold between two presses is not put back", async () => {
    const s = await step();
    const save = s.save(null);
    await save(mug);
    guestStore().set("seen-products", JSON.stringify(list().map((x) => ({ ...x, quantity: 1 }))));
    await s.store.reload(["products"]);
    await save({ ...mug, name: "Cup" });
    expect(list().map((x) => [x.name, x.quantity])).toEqual([["Cup", 1]]);
  });

  it("one size changed after another one sold: the pieces sold stay sold", async () => {
    const s = await step();
    const shirt = { kind: "clothing" as const, name: "Shirt", price: "5", image: photo, description: "" };
    const sizes = (M: number, L: number) => [{ name: "M", quantity: M, from: "M" }, { name: "L", quantity: L, from: "L" }];
    const id = (await s.save(null)({ ...shirt, sizes: sizes(10, 5) })) as number;
    const save = s.save(s.now(id));
    const sold = async (M: number, L: number) => {
      guestStore().set("seen-products", JSON.stringify(list().map((x) => ({ ...x, quantity: M + L, sizes: [{ name: "M", quantity: M }, { name: "L", quantity: L }] }))));
      await s.store.reload(["products"]);
    };
    const now = () => (list() as unknown as { sizes: { quantity: number }[] }[])[0].sizes.map((z) => z.quantity);
    await sold(8, 5);
    expect(await save({ ...shirt, sizes: sizes(10, 7) })).toBe(id);
    expect(now()).toEqual([8, 7]);
    /* the step still open: another press goes from what it kept */
    await sold(6, 7);
    await save({ ...shirt, sizes: sizes(10, 9) });
    expect(now()).toEqual([6, 9]);
  });
});
