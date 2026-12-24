/* The setup as the pages have it and as it is saved, and which changes of its link and steps are ones a page may send
   (setup.ts). What they do on the server: server/store/setup.pg.test.ts. */
import { describe, expect, it } from "vitest";
import { KINDS, readKind } from "./kinds";
import { holdOver, readOp } from "./ops";
import { deliveryOnTop, flatSetup, linkOp, setupAfterProducts, STEP, stepOp, withStep } from "./setup";

const { read, write } = KINDS.setup;
const saved = (o: object) => write(read(o));

describe("the setup read and written", () => {
  const own = { mode: "own", kind: 1, name: "Sami", phone: "+962791234567", city: "Amman", address: "Street 1", fee: 2, cities: ["Amman"], courierNote: "Ring twice" };
  const full = JSON.parse(saved({ name: "Olive", description: "زيت", descriptionEn: "Oil", color: "#004956", phone: "0791234567", whatsapp: "", slug: "olive", done: [true, true, true, false, true, false], pickup: true, logo: `/media/${"a".repeat(24)}`, product: { id: 4, kind: "standard", name: "Oud", price: "10", quantity: 3 }, shipping: own, pays: ["cash"] }));

  it("keeps the text it is saved in, with pickup and shipping beside the other fields", () => {
    expect(full).toMatchObject({ name: "Olive", slug: "olive", pickup: true, shipping: own, pays: ["cash"] });
    expect(full).not.toHaveProperty("delivery");
    for (const text of [JSON.stringify(full), saved({ name: "Old", shipping: { mode: "seen", city: "Amman", address: "A" } }), saved({})]) {
      expect(write(readKind("setup", text))).toBe(text);
      const once = read(JSON.parse(text));
      expect(read(once)).toEqual(once);
      expect(flatSetup(once)).toEqual(JSON.parse(text));
    }
  });
  it("a store that never chose its ways to pay stays so, a new one starts with none", () => {
    expect(read({ name: "Old" })).not.toHaveProperty("pays");
    expect(readKind("setup", null)).toMatchObject({ name: "", slug: "", pays: [], done: [false, false, false, false, false, false], delivery: { pickup: false, shipping: null } });
  });
  it("a step once done stays so", () => {
    const s = withStep(read(full), STEP.product);
    expect(s.done).toEqual([true, true, true, true, true, false]);
    expect(withStep(s, STEP.product)).toBe(s);
  });
});

describe("what a page may send", () => {
  it("its link and the three steps it finishes itself, with nothing more in them", () => {
    for (const op of [linkOp("", "olive"), linkOp("olive", "green"), linkOp("", "api"), stepOp(1), stepOp(2), stepOp(5)]) expect(readOp(op)).toEqual(op);
    const [link, step] = [linkOp("", "olive"), stepOp(1)];
    for (const no of [{ ...link, slug: "" }, { ...link, slug: "Not A Link" }, { ...link, was: null }, { ...link, id: "main" }, { ...link, held: true }, { ...step, step: 3 }, { ...step, step: 4 }, { ...step, step: 6 }, { ...step, step: "1" }, { ...step, id: "link" }, { ...step, done: true }]) expect(readOp(no)).toBeNull();
  });
  it("never its link or its steps as fields", () => {
    const set = (to: object) => readOp({ op: "set", kind: "setup", id: "main", was: Object.fromEntries(Object.keys(to).map((k) => [k, ""])), set: to });
    expect(set({ name: "Green" })).toBeTruthy();
    expect([set({ slug: "green" }), set({ done: [true] }), set({ pickup: true }), set({ shipping: null })]).toEqual([null, null, null, null]);
  });
});

it("the first product, also one changed after a Save whose answer was lost, is named in the setup by its id", async () => {
  const row = (id: number, name: string) => ({ id, name, price: 5, quantity: 1, kind: "standard" });
  const copy = (name: string) => ({ kind: "standard", name, price: "5", quantity: 1 });
  const after = async (before: object[], next: object[], product: object | null) => {
    const texts: Record<string, string> = { "seen-setup": saved({ name: "Olive" }), "seen-products": JSON.stringify(before) };
    const held = holdOver(async (key) => texts[key] ?? null, 1);
    const had = await held.rows("products");
    held.setRows("products", next.map((x) => had.find((y) => JSON.stringify(y) === JSON.stringify(x)) ?? x) as never);
    if (product) held.setValue("setup", { ...(await held.value("setup")), product } as never);
    await setupAfterProducts(held);
    return (await held.value("setup")).product as { id?: number; name: string } | null;
  };
  expect(await after([], [row(4, "Oud")], copy("Oud"))).toMatchObject({ id: 4 });
  expect(await after([row(4, "Oud"), row(9, "Mug")], [row(4, "Musk"), row(9, "Mug")], copy("Musk"))).toMatchObject({ id: 4, name: "Musk" });
  /* several, or none of the step's own: not known which */
  expect(await after([row(4, "Oud"), row(9, "Mug")], [row(4, "Musk"), row(9, "Cup")], copy("Musk"))).not.toHaveProperty("id");
  expect(await after([row(4, "Oud")], [row(4, "Musk")], null)).toBeNull();
});

describe("the delivery changed on two devices (deliveryOnTop)", () => {
  const own = { mode: "own" as const, kind: 1, name: "Sami", phone: "+962791234567", city: "Amman", address: "Street 1", fee: 2, cities: ["Amman"] };
  const seen = { mode: "seen" as const, kind: 0, name: "Bastah Ship", phone: "", city: "Amman", address: "Street 1" };
  const at = (shipping: typeof own | typeof seen | null, pickup = false) => ({ pickup, shipping });

  it("each part: his where he changed it, the newer one elsewhere", () => {
    expect(deliveryOnTop(at(own), at({ ...own, fee: 3 }), at({ ...own, name: "Rami", cities: ["Irbid"] }, true))).toEqual(at({ ...own, fee: 3, name: "Rami", cities: ["Irbid"] }, true));
    expect(deliveryOnTop(at(own, true), at(own, false), at({ ...own, fee: 9 }, true))).toEqual(at({ ...own, fee: 9 }, false));
    expect(deliveryOnTop(at(own), at(own), at(null, true))).toEqual(at(null, true));
  });
  it("another way of delivering keeps its own fields together; the pickup place is the newer one", () => {
    const moved = { ...seen, address: "Street 9" };
    expect(deliveryOnTop(at(seen), at(own), at(moved))).toEqual(at({ ...own, address: "Street 9" }));
    expect(deliveryOnTop(at(own), at({ ...own, fee: 3 }), at(moved))).toEqual(at({ ...own, fee: 3, address: "Street 9" }));
    expect(deliveryOnTop(at(null), at(own), at(seen))).toEqual(at(own));
  });
});
