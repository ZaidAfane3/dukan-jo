/* His products sent through the page's memory (memory.ts), where answers get lost: a stock is sent as a difference, so one
   counted twice would show. The list and its ops are put in the tables here, as the pages and the server will have them;
   the server is a small stand-in that does a change as the real one does and keeps its answers. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanProduct, type Product } from "../records";
import { valueVersion } from "@/server/storeVersion";
import type { Kind, Lists, ListKind } from "./kinds";
import type { Op, OpRule } from "./ops";
import type { Outcome } from "./backend";

vi.mock("./kinds", async (real) => {
  const kinds = await real<typeof import("./kinds")>();
  const { productList } = await import("./products");
  Object.assign(kinds.LISTS, { products: productList });
  (kinds.EVERY_KIND as string[]).push("products");
  (kinds.KIND_KEYS as string[]).push(productList.key);
  return kinds;
});
const kept = new Map<string, string>();
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), key: () => null, length: 0 };
const win = Object.assign(new EventTarget(), { localStorage: storage, sessionStorage: storage, location: new URL("https://x.test/dashboard") });
Object.assign(globalThis, { Storage: class { length = 0; }, localStorage: storage, sessionStorage: storage, window: win, document: Object.assign(new EventTarget(), { visibilityState: "visible" }), BroadcastChannel: undefined });

const { holdOver, itemsOf, kindIn, OPS, readOp, runOps, savedNow, tempId } = await import("./ops");
const { isList, keyOf, readKind } = await import("./kinds");
const { movedInAll, productDiff, productOps, undoOf } = await import("./products");
const { REQUEST_KEY } = await import("../sendChange");
(OPS as Record<string, Readonly<Record<string, OpRule>>>).products = productOps;
const PRODUCTS = "products" as ListKind;

/* ---------------- the server ---------------- */
let server: { rev: number; saved: Record<string, string>; answers: Map<string, string> };
let posts: Op[][] = [];
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const version = (text?: string) => (text ? valueVersion(text) : "");
const rows = () => JSON.parse(server.saved["seen-products"]) as Product[];
/** A sale, a return or another device */
const elsewhere = (f: (p: Product) => Product) => {
  server.saved["seen-products"] = JSON.stringify(rows().map(f));
  server.rev++;
};
const sold = (n: number) => elsewhere((p) => ({ ...p, quantity: p.quantity - n }));
async function serve(url: string, o: RequestInit = {}): Promise<Response> {
  const { rev, saved } = server;
  if (!o.body) {
    const ask = new URL(url, "https://x.test").searchParams;
    const kinds = (ask.get("of") ?? "").split(",") as Kind[];
    const versions = Object.fromEntries(kinds.map((k) => [k, version(saved[keyOf(k)])]));
    const same = kinds.filter((k) => (ask.get("have") ?? "").split(",").includes(`${k}:${versions[k]}`));
    return json(200, { result: "ok", rev, versions, same, values: Object.fromEntries(kinds.filter((k) => !same.includes(k)).map((k) => [k, readKind(k, saved[keyOf(k)] ?? null)])) });
  }
  const id = `${(o.headers as Record<string, string>)[REQUEST_KEY]} ${o.body as string}`;
  const again = server.answers.get(id);
  if (again) return new Response(again);
  const ops = (JSON.parse(o.body as string) as { do: unknown[] }).do.map(readOp);
  posts.push(ops as Op[]);
  if (ops.some((x) => !x)) return json(400, { result: "invalid" });
  const held = holdOver(async (key) => saved[key] ?? null, Date.now());
  const did = await runOps(held, ops as Op[], { now: Date.now(), facts: {} });
  const step = (k: Kind, to = saved[keyOf(k)]) => ({ [k]: { from: version(saved[keyOf(k)]), to: version(to) } });
  if ("no" in did) {
    const op = (ops as Op[]).find((x) => x.id === did.id) as Op;
    return did.no === "changed" ? json(409, { result: "changed", kind: op.kind, rev, versions: step(op.kind), ...(await savedNow(held, op, op.id)) }) : json(409, { result: did.no });
  }
  const written = await held.written();
  if (written.length) server.rev++;
  server.saved = { ...saved, ...Object.fromEntries(written.map((w) => [w.key, w.text])) };
  const named = [...new Set((ops as Op[]).map((x) => x.kind))];
  const values: Record<string, unknown> = {};
  for (const k of named) if (!isList(k)) values[k] = await kindIn(held, k);
  const said = JSON.stringify({ result: "ok", rev: server.rev, now: Date.now(), versions: Object.assign({}, ...named.map((k) => step(k, server.saved[keyOf(k)]))), values, items: await itemsOf(held, ops as Op[]), data: did.data });
  server.answers.set(id, said);
  return new Response(said);
}
/* what happens to the next changes: done with its answer lost, never arrived, or (none left) answered */
let next: ("lost" | "never")[] = [];
vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
  if (!url.startsWith("/api/store/")) return json(200, {});
  const how = o.body ? next.shift() : undefined;
  if (how !== "never") {
    const r = await serve(url, o);
    if (!how) return r;
  }
  throw new Error("offline");
});

const { installAccounts, signInAs } = await import("../demoSandbox");
const { addItem, change, kindNow, ready, reload, send, setItem, undoItem } = await import("./memory");
installAccounts();

const product = (x: object = {}): Product => cleanProduct({ id: 5, name: "Shirt", price: 10, images: ["/media/a"], quantity: 10, unlimited: false, created: 1_700_000_000_000, ...x }) as Product;
const list = () => kindNow(PRODUCTS) as unknown as Product[];
const his = () => list().find((p) => p.id === 5) as Product;
type P = Lists[ListKind];
const save = (saw: Product, x: Partial<Product>, more?: unknown) => setItem(PRODUCTS, saw as unknown as P, { ...saw, ...x } as unknown as P, { more });
const add = (id: string, p: Partial<Product>) => addItem(PRODUCTS, id, p as Partial<P>);
const stock = () => rows()[0].quantity;
const off = async (job: Promise<Outcome>) => expect(await job).toEqual({ result: "offline" });
const ok = async (job: Promise<Outcome>) => {
  const r = await job;
  expect(r.result).toBe("ok");
  return r as Extract<Outcome, { result: "ok" }>;
};
const itemOf = (r: Outcome) => (r as unknown as { items: { products: { value: Product }[] } }).items.products[0].value;
const goal = async (amount: number) => ok(change("goal", kindNow("goal") ?? { amount: 0 }, { amount }));
const twice = (first: "lost" | "never") => (next = [first, "never"]);

let n = 0;
beforeEach(async () => {
  server = { rev: 1, saved: { "seen-products": JSON.stringify([product()]) }, answers: new Map() };
  kept.clear();
  signInAs(`s${++n}@x.com`);
  next = [];
  await ready(PRODUCTS, "goal");
  posts = [];
});

describe("the same Save pressed again after its answer got lost", () => {
  it.each([
    ["another change was kept meanwhile", () => goal(50)],
    ["the list was read again", async () => (win.dispatchEvent(new Event("online")), reload([PRODUCTS]))],
  ])("counts once, also when %s", async (_, meanwhile) => {
    const saw = his();
    twice("lost");
    await off(save(saw, { quantity: 15 }));
    server.rev++;
    await meanwhile();
    await ok(save(saw, { quantity: 15 }));
    expect(stock()).toBe(15);
    expect(his().quantity).toBe(15);
  });

  it("with a form opened on the list as it is now, is a new one: 8, read as 8, two come back, 8 again", async () => {
    twice("lost");
    await off(save(his(), { quantity: 8 }));
    await reload([PRODUCTS]);
    sold(-2);
    await reload([PRODUCTS]);
    expect(his().quantity).toBe(10);
    await ok(save(his(), { quantity: 8 }));
    expect([stock(), his().quantity]).toEqual([8, 8]);
  });

  it("an Undo pressed again after its answer got lost gives back once", async () => {
    const r = await ok(save(his(), { quantity: 8 }));
    const set = undoOf({ was: {}, set: {}, stock: [{ was: 10, set: 8 }] }, itemOf(r), r.data.moved as never);
    const undo = () => send([{ op: "set", kind: PRODUCTS, id: "5", ...set } as Op]);
    twice("lost");
    await off(undo());
    await goal(3);
    await ok(undo());
    expect(stock()).toBe(10);
  });
});

/* The Undo of the Products page: 10, saved as 15, then taken back with its answer lost (the server has 10) */
describe("an Undo whose answer got lost", () => {
  const undoOfSave = async (saw: Product, x: Partial<Product>) => {
    const r = await ok(save(saw, x));
    return undoItem(PRODUCTS, "5", undoOf(productDiff(saw, { ...saw, ...x } as Product) as never, itemOf(r), movedInAll(r.data)) as never);
  };
  const lostUndo = async (how: "lost" | "never" = "lost") => {
    const undo = await undoOfSave(his(), { quantity: 15 });
    twice(how);
    await off(undo());
    expect([stock(), his().quantity]).toEqual([how === "lost" ? 10 : 15, 15]);
    return undo;
  };

  it.each(["lost", "never"] as const)("(%s) then another Save and its Undo: pressed again it takes the 5 back once", async (how) => {
    const undo = await lostUndo(how);
    const undoPrice = await undoOfSave(his(), { price: 12 });
    expect(rows()[0]).toMatchObject({ price: 12, quantity: 15 });
    await ok(undoPrice());
    await ok(undo());
    expect(rows()[0]).toMatchObject({ price: 10, quantity: 10 });
    expect(his().quantity).toBe(10);
  });

  it.each(["lost", "never"] as const)("(%s) then a number typed over what the page still shows: that number is kept", async (how) => {
    await lostUndo(how);
    await ok(save(his(), { quantity: 12 }));
    expect([stock(), his().quantity]).toEqual([12, 12]);
  });

  it("the list read again, then another Save: the Undo is done already, and is not done twice", async () => {
    const undo = await lostUndo();
    await reload([PRODUCTS]);
    await ok(save(his(), { price: 12 }));
    await ok(undo());
    expect(rows()[0]).toMatchObject({ price: 12, quantity: 10 });
  });

  it("the Save after it has no answer either: the Undo waits for that one", async () => {
    const undo = await lostUndo();
    const saw = his();
    next = [];
    const real = globalThis.fetch;
    let sent = 0;
    vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
      if (o.body && ++sent > 1) await real(url, o).then(() => Promise.reject(new Error("offline")));
      return real(url, o);
    });
    await off(save(saw, { price: 12 }));
    await off(undo());
    vi.stubGlobal("fetch", real);
    await ok(save(saw, { price: 12 }));
    await ok(undo());
    expect(rows()[0]).toMatchObject({ price: 12, quantity: 10 });
  });

  it("a Save with no answer, then the Undo of the one before it: the Save pressed again counts once", async () => {
    const undo = await undoOfSave(his(), { quantity: 8 });
    const saw = his();
    twice("lost");
    await off(save(saw, { quantity: 20 }));
    await ok(undo());
    expect(stock()).toBe(22);
    await ok(save(saw, { quantity: 20 }));
    expect(stock()).toBe(22);
  });
});

describe("other words after a lost one", () => {
  it.each([["was done", "lost"], ["was not", "never"]] as const)("that %s: what he typed last is what there is", async (_, how) => {
    const saw = his();
    twice(how);
    await off(save(saw, { quantity: 15 }));
    await ok(save(saw, { quantity: 17 }));
    expect(stock()).toBe(17);
  });

  it("the Undo of the Save after it takes both back, also when that one said the same as the first", async () => {
    for (const typed of [17, 15]) {
      const saw = his();
      const was = stock();
      twice("lost");
      await off(save(saw, { quantity: 15 + was - 10 }));
      const r = await ok(save(saw, { quantity: typed + was - 10, name: "Coat" }));
      const back = undoOf(productDiff(saw, { ...saw, quantity: typed + was - 10, name: "Coat" }) as never, itemOf(r), movedInAll(r.data));
      await ok(send([{ op: "set", kind: PRODUCTS, id: "5", ...back } as Op]));
      expect(rows()[0]).toMatchObject({ quantity: was, name: "Shirt" });
      await reload([PRODUCTS]);
    }
  });

  it("his number put back, and another field changed: the number is as he saw it", async () => {
    const saw = his();
    twice("lost");
    await off(save(saw, { quantity: 15 }));
    await ok(save(saw, { price: 12 }));
    expect(rows()[0]).toMatchObject({ quantity: 10, price: 12 });
  });

  it("the form opened again on what the lost one did: only what he changes there counts", async () => {
    twice("lost");
    await off(save(his(), { quantity: 15 }));
    await reload([PRODUCTS]);
    await ok(save(his(), { quantity: 17 }));
    expect(stock()).toBe(17);
  });

  it("three in a row, with a sale between: the sale stays sold", async () => {
    const saw = his();
    twice("lost");
    await off(save(saw, { quantity: 8 }));
    /* the first is answered now, and the second gets no answer */
    next = [];
    const real = globalThis.fetch;
    let sent = 0;
    vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
      if (o.body && ++sent > 1) await real(url, o).then(() => Promise.reject(new Error("offline")));
      return real(url, o);
    });
    await off(save(saw, { quantity: 6 }));
    vi.stubGlobal("fetch", real);
    sold(1);
    await ok(save(saw, { quantity: 4 }));
    expect(stock()).toBe(3);
  });

  it("a size renamed in the lost one keeps its pieces", async () => {
    const sizes = (...z: [string, number][]) => ({ kind: "clothing" as const, sizes: z.map(([name, quantity]) => ({ name, quantity })) });
    elsewhere(() => product(sizes(["Medium", 4], ["L", 2])));
    await reload([PRODUCTS]);
    const saw = his();
    twice("lost");
    await off(save(saw, sizes(["M", 5], ["L", 2]), { Medium: "M" }));
    await ok(save(saw, { ...sizes(["M", 7], ["L", 2]), price: 11 }, { Medium: "M" }));
    expect(rows()[0].sizes?.map((z) => [z.name, z.quantity])).toEqual([["M", 7], ["L", 2]]);
  });
});

describe("a new product", () => {
  const { id: _i, created: _c, ...typed } = product({ name: "New", quantity: 4 });
  const made = () => rows().filter((p) => p.id !== 5);

  it("goes with its stock, and is the item of its answer", async () => {
    const r = await ok(add(tempId(), typed));
    expect(itemOf(r)).toMatchObject({ id: 6, name: "New", quantity: 4 });
    expect(list().map((p) => p.id)).toEqual([6, 5]);
  });

  it("its answer lost, then his words corrected: one, with his last words, and what sold meanwhile stays sold", async () => {
    const id = tempId();
    twice("lost");
    await off(add(id, typed));
    elsewhere((p) => (p.id === 6 ? { ...p, quantity: p.quantity - 1 } : p));
    const r = await ok(add(id, { ...typed, name: "Better", quantity: 6 }));
    expect(made()).toMatchObject([{ id: 6, name: "Better", quantity: 5 }]);
    expect(itemOf(r)).toMatchObject({ id: 6, name: "Better" });
  });

  it("and the correction lost too: still one, its number counted once", async () => {
    const id = tempId();
    twice("lost");
    await off(add(id, typed));
    /* the first is answered now, the correction is done and gets no answer */
    const real = globalThis.fetch;
    let sent = 0;
    vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
      if (o.body && ++sent > 1) await real(url, o).then(() => Promise.reject(new Error("offline")));
      return real(url, o);
    });
    await off(add(id, { ...typed, quantity: 6 }));
    vi.stubGlobal("fetch", real);
    elsewhere((p) => (p.id === 6 ? { ...p, quantity: p.quantity - 1 } : p));
    await ok(add(id, { ...typed, quantity: 9 }));
    expect(made()).toMatchObject([{ id: 6, quantity: 8 }]);
  });
});

/* Any order of these: Saves with answers lost in any way, sales and returns, other changes, the list read again, the form
   closed and opened again, and the Undo of the last Save, its answers lost too. A Save that is kept leaves what he typed,
   and what came and went since he saw his number; its Undo leaves the number he saw then, and the same. */
it.each(Array.from({ length: 150 }, (_, i) => i + 1))("in any order, his number counts once (%i)", async (seed) => {
  let x = seed * 2_654_435_761;
  const dice = (sides: number) => ((x = (Math.imul(x ^ (x >>> 15), 2_246_822_507) + 0x9e3779b9) >>> 0), x % sides);
  let since = 0;
  const known = new WeakMap<object, number>();
  /* the number the page has is from now, when it is another one or was just read */
  const heard = (read = false) => void ((read || !known.has(his())) && known.set(his(), since));
  const read = async () => {
    await reload([PRODUCTS]);
    heard(true);
  };
  /* a form opened on it */
  let sawAt = 0;
  const look = () => {
    sawAt = known.get(his()) as number;
    return his();
  };
  elsewhere((p) => ({ ...p, quantity: 500 }));
  await read();
  let saw = look();
  const log: string[] = [];
  /* what can be taken back, the last first. Not while a Save has no answer: nobody knows then what is there */
  const undos: { undo: () => Promise<Outcome>; saw: number; at: number }[] = [];
  let open = false;
  for (let i = 0; i < 40; i++) {
    const what = dice(10);
    if (what < 4) {
      const typed = 480 + dice(5) * 10;
      next = Array.from({ length: dice(5) }, () => (dice(2) ? "lost" : "never"));
      log.push(`save ${saw.quantity}->${typed} ${next.join()}`);
      const r = await save(saw, { quantity: typed });
      next = [];
      open = r.result !== "ok";
      heard();
      if (r.result === "ok") {
        expect(stock(), log.join("\n")).toBe(typed + since - sawAt);
        const back = typed !== saw.quantity && undoOf(productDiff(saw, { ...saw, quantity: typed }) as never, itemOf(r), movedInAll((r as { data: object }).data));
        if (back) undos.push({ undo: undoItem(PRODUCTS, "5", back), saw: saw.quantity, at: sawAt });
        await read();
        saw = look();
      } else expect(r.result, log.join("\n")).toBe("offline");
    } else if (what === 4) {
      const by = dice(7) - 3;
      sold(by);
      since -= by;
      log.push(`sold ${by}`);
    } else if (what === 5) {
      await goal(dice(1000) + 1);
      log.push("goal");
    } else if (what === 6) {
      await read();
      log.push("read");
    } else if (what > 7) {
      const last = undos.at(-1);
      if (!last || open) continue;
      next = Array.from({ length: dice(5) }, () => (dice(2) ? "lost" : "never"));
      log.push(`undo to ${last.saw} ${next.join()}`);
      const r = await last.undo();
      next = [];
      heard();
      if (r.result !== "ok") {
        expect(r.result, log.join("\n")).toBe("offline");
        continue;
      }
      expect(stock(), log.join("\n")).toBe(last.saw + since - last.at);
      undos.pop();
      await read();
      saw = look();
    } else {
      saw = look();
      /* a Save with no answer is as another device's to a form opened after it: no Undo takes it back */
      if (open) undos.length = 0;
      log.push(`opened ${saw.quantity}`);
    }
  }
});
