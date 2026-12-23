/* The setup's product step (setup.ts setupProductSaver): Save pressed again ("Try again" after a failed send, a second
   press, the step closed and opened again) updates the same product, never adds another. */
import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
});

const { setupProductNow, setupProductSaver } = await import("./setup");

const photo = "data:image/png;base64,iVBORw0KGgo=";
const mug = { kind: "standard" as const, name: "Mug", price: "5", quantity: 4, image: photo, description: "" };
const list = () => JSON.parse(store.get("seen-products") ?? "[]") as { id: number; name: string; price: number; quantity: number }[];

beforeEach(() => store.clear());

describe("the setup's product step", () => {
  it("saved again, it stays one product", () => {
    const save = setupProductSaver(null);
    const id = save(mug);
    expect(id).toBeTruthy();
    expect(save(mug)).toBe(id);
    expect(save({ ...mug, name: "Big mug" })).toBe(id);
    expect(list().map((x) => [x.id, x.name])).toEqual([[id, "Big mug"]]);
  });

  it("a price changed and changed back is written back", () => {
    const id = setupProductSaver(null)(mug)!;
    const save = setupProductSaver(setupProductNow(id));
    save({ ...mug, price: "6" });
    save({ ...mug, price: "5" });
    expect(list().map((x) => x.price)).toEqual([5]);
  });

  it("closed after a failed send and opened again, it goes on with the same product", () => {
    const id = setupProductSaver(null)(mug)!;
    expect(setupProductSaver(setupProductNow(id))(mug)).toBe(id);
    expect(list()).toHaveLength(1);
  });

  it("stock sold between two presses is not put back", () => {
    const save = setupProductSaver(null);
    save(mug);
    store.set("seen-products", JSON.stringify(list().map((x) => ({ ...x, quantity: 1 }))));
    save({ ...mug, name: "Cup" });
    expect(list().map((x) => [x.name, x.quantity])).toEqual([["Cup", 1]]);
  });
});
