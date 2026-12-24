/* His products one change at a time (components/store/products.ts, rules/products.ts), on a real Postgres. It writes rows,
   so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name
   ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_products_test npx vitest run server/store/products.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanProduct, type Product } from "@/components/records";
import { REQUEST_KEY } from "@/components/sendChange";
import type { Row } from "@/components/store/kinds";
import { addOf, cellsOf, MANY, productDiff, undoAddOf, undoOf, type Moved, type OrderLine, type ProductChange } from "@/components/store/products";
import { RETURNS_DEFAULT } from "@/components/returnRules";

vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the change's own query that starts so, on the connection that keeps its answer: not done, or done with its answer lost
   on the way back */
let stop: { at: string; done: boolean } | null = null;
const keeps = new WeakSet<object>();
const query = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = typeof a[0] === "string" ? a[0] : "";
  if (text.startsWith("INSERT INTO request_answers")) keeps.add(this);
  const mine = !/^(COMMIT|ROLLBACK)/.test(text) || keeps.delete(this);
  if (!stop || !mine || !text.startsWith(stop.at)) return query.apply(this, a);
  const { done } = stop;
  stop = null;
  return Promise.resolve(done ? query.apply(this, a) : null).then(() => Promise.reject(new Error("lost")));
};

const PIC = "/img/a.jpg";
const oud = (x: object = {}) => ({ id: 1, name: "Oud", price: 10, images: [PIC], quantity: 10, kind: "standard", created: 1_700_000_000_000, ...x });
const shirt = (x: object = {}) => ({ id: 2, name: "Shirt", price: 8, images: [PIC], kind: "clothing", sizes: [{ name: "M", quantity: 5 }, { name: "L", quantity: 5 }], quantity: 10, created: 1_700_000_000_000, ...x });
const colour = (id: string, stock: number | Record<string, number>) => ({ id, ar: "", en: id, hex: "#112233", ...(typeof stock === "number" ? { quantity: stock } : { sizes: stock }) });
const bag = (x: object = {}) => ({ id: 3, name: "Bag", price: 6, images: [PIC], kind: "standard", colours: [colour("c1", 5), colour("c2", 5)], quantity: 10, created: 1_700_000_000_000, ...x });
const shoe = (x: object = {}) => ({ id: 4, name: "Shoe", price: 9, images: [PIC], kind: "shoes", sizes: [{ name: "40", quantity: 10 }, { name: "41", quantity: 10 }], colours: [colour("c1", { "40": 5, "41": 5 }), colour("c2", { "40": 5, "41": 5 })], quantity: 20, created: 1_700_000_000_000, ...x });

describe.skipIf(!ok)("his products on a local Postgres", () => {
  let pool: pg.Pool;
  let so: typeof import("../storeOrders");
  let rt: typeof import("../returns");
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; slug: string; email: string; cookie: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;
  type Answer = { status: number; body: Body };

  async function store(products: object[] = [oud()], more: Record<string, unknown> = {}, plan = "pro"): Promise<Store> {
    const k = ++n;
    const [email, slug] = [`p${k}@example.test`, `prod-${k}`];
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, $3) ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = $3`, [id, slug, plan]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash", "cliq"] };
    for (const [key, value] of Object.entries({ "seen-setup": setup, "seen-storefront": {}, "seen-products": products, ...more })) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, slug, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  /* `ops` sent to the address of the first one */
  async function send(s: Store, ops: object | object[], key = `products-test-${++n}`): Promise<Answer> {
    const all = (Array.isArray(ops) ? ops : [ops]).map((o) => ({ kind: "products", ...(o as Row) })) as Row[];
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(new NextRequest(`http://${HOST}/api/store/change/${String(all[0].kind)}/${encodeURIComponent(String(all[0].id))}`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), [REQUEST_KEY]: key },
      body: JSON.stringify({ do: all }),
    }));
    return { status: r.status, body: (await r.json()) as Body };
  }
  const text = async (s: Store, key: string) => (await import("./values")).savedValue(pool, s.id, key);
  const rows = async (s: Store): Promise<Row[]> => JSON.parse((await text(s, "seen-products")) ?? "[]");
  const item = async (s: Store, id: number) => cleanProduct((await rows(s)).find((x) => x.id === id) ?? {}) as Product;
  const cells = (p: Product) => Object.fromEntries(cellsOf(p).map((c) => [[c.size, c.colour].filter(Boolean).join("/") || "all", c.n]));
  const stock = async (s: Store, id = 1) => cells(await item(s, id));
  const rev = async (s: Store) => (await import("./values")).revNow(pool, s.id);
  const history = async (s: Store) => (await pool.query(`SELECT product_id, size, colour, change, stock_after, reason FROM stock_history WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => ({ id: Number(r.product_id), size: String(r.size ?? ""), colour: String(r.colour ?? ""), by: Number(r.change), after: r.stock_after === null ? null : Number(r.stock_after), reason: String(r.reason) }));
  const diwan = (key: string, value: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  const edit = (saw: Product, to: object, renamed?: Record<string, string>) => ({ op: "set", id: String(saw.id), ...(productDiff(saw, cleanProduct({ ...saw, ...to }) as Product, renamed) as ProductChange) });
  const newPhone = () => `079${1_000_000 + ((++n * 7919) % 8_999_999)}`;
  async function order(s: Store, lines: object[] = [{ id: 1, qty: 3 }], pay = "cash"): Promise<{ id: string; number: number } | null> {
    const phone = newPhone();
    const r = await so.placeStoreOrder(s.slug, { lines, customer: { name: "Sara Test", phone, pay, fulfil: "pickup" }, lang: "en" });
    if (r.status !== 200) return null;
    const number = (r.body as { order: { number: number } }).order.number;
    return { id: String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 AND number = $2`, [s.id, number])).rows[0].id), number };
  }

  beforeAll(async () => {
    pool = await (await import("../db")).db();
    [so, rt] = [await import("../storeOrders"), await import("../returns")];
  }, 60_000);
  beforeEach(async () => {
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('product_alerts', 'product_colours', 'plans')`);
    await diwan("order_returns", { ...RETURNS_DEFAULT, on: true });
  });
  afterAll(async () => {
    await pool?.query(`DELETE FROM platform_settings WHERE key = 'order_returns'`);
    /* what goes on after an answer ends first */
    await new Promise((r) => setTimeout(r, 300));
    await pool?.end();
  });

  /* ---------------- the ledger ---------------- */

  /* Many things at once on one store: orders placed, confirmed, cancelled, brought back and returned; its stock typed and
     its sizes renamed on two pages; an own order's stock taken and given back; and Undos. What each cell must hold at the
     end is worked out from the answers alone: what was there, what each change said it moved, less what orders hold. */
  describe("the ledger", () => {
    /* a size keeps its place whatever it is called: its names are of one set */
    const NAMES = [["M", "Medium", "Mid"], ["L", "Large", "Big"]];
    const place = (size: string) => (size ? String(NAMES.findIndex((x) => x.includes(size))) : "");
    const cell = (id: number, size: string, c: string) => `${id}|${place(size)}|${c}`;
    const START = [oud({ quantity: 12 }), shirt({ sizes: [{ name: "M", quantity: 12 }, { name: "L", quantity: 12 }] }), bag({ colours: [colour("c1", 12), colour("c2", 12)] }), shoe({ sizes: [{ name: "M", quantity: 16 }, { name: "L", quantity: 16 }], colours: [colour("c1", { M: 8, L: 8 }), colour("c2", { M: 8, L: 8 })] })];
    const sums = async (s: Store) => new Map((await rows(s)).flatMap((r) => cellsOf(cleanProduct(r) as Product).map((c): [string, number] => [cell(Number(r.id), c.size, c.colour), c.n])));

    /* the same numbers from the same seed, a run of its own for each hand */
    const random = (seed: number) => {
      let a = seed >>> 0;
      return (under: number) => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) % under;
      };
    };

    type Way = "once" | "twice" | "lost";
    async function run(seed: number, way: Way) {
      const s = await store(START);
      const start = await sums(s);
      const ledger = new Map(start);
      const add = (k: string, by: number) => ledger.set(k, (ledger.get(k) ?? 0) + by);
      const did = { edits: 0, renames: 0, undone: 0, refused: 0, orders: 0, returns: 0, own: 0 };
      /* one press: its request once; twice at the same moment; or its answer lost and the same asked again */
      const press = async (ops: object): Promise<Answer> => {
        const key = `ledger-${seed}-${++n}`;
        const same = () => send(s, ops, key);
        if (way === "once") return same();
        const [a, b] = way === "twice" ? await Promise.all([same(), same()]) : [await same(), await same()];
        /* not done has no kept answer: what is said of it may have changed meanwhile */
        if (a.status === 200 && b.status === 200) expect(b).toEqual(a);
        return a.status === 200 ? a : b;
      };
      /* a step of an order names what it goes from, so the same again changes nothing */
      const step = async <T,>(f: () => Promise<T>): Promise<T> => {
        if (way === "once") return f();
        if (way === "twice") return (await Promise.all([f(), f()]))[0];
        await f();
        return f();
      };
      const moved = (id: number, list: readonly Moved[]) => list.forEach((m) => add(cell(id, m.size ?? "", m.colour ?? ""), m.by));

      /* a page of his products: opens one, types for a while, saves; now and then takes it back */
      const page = async (rnd: ReturnType<typeof random>) => {
        for (let k = 0; k < 14; k++) {
          const saw = await item(s, 1 + rnd(4));
          await new Promise((r) => setTimeout(r, rnd(25)));
          const now = JSON.parse(JSON.stringify(saw)) as Product;
          const renamed: Record<string, string> = {};
          if (now.sizes && rnd(3) === 0) {
            const at = rnd(2);
            const old = now.sizes[at].name;
            const name = NAMES[at].filter((x) => x !== old)[rnd(2)];
            renamed[old] = name;
            now.sizes[at].name = name;
            for (const c of now.colours ?? []) if (c.sizes) c.sizes = Object.fromEntries(Object.entries(c.sizes).map(([z, x]) => [z === old ? name : z, x]));
          }
          /* one or two of its numbers: some more, some fewer, sometimes none */
          const typed = (x: number) => (rnd(5) === 0 ? 0 : Math.max(0, x + rnd(9) - 4));
          for (let i = 0; i <= rnd(2); i++) {
            const c = now.colours?.[rnd(2)];
            const z = now.sizes?.[rnd(2)];
            if (c?.sizes && z) c.sizes[z.name] = typed(c.sizes[z.name]);
            else if (c) c.quantity = typed(c.quantity ?? 0);
            else if (z) z.quantity = typed(z.quantity);
            else now.quantity = typed(now.quantity);
          }
          const change = productDiff(saw, now, renamed);
          if (!change) continue;
          const r = await press({ op: "set", id: String(saw.id), ...change });
          if (r.status !== 200) {
            expect(r.body.result).toBe("changed");
            did.refused++;
            continue;
          }
          did.edits++;
          if (change.renamed) did.renames++;
          moved(saw.id, r.body.data.moved);
          if (rnd(3)) continue;
          const back = undoOf(change, r.body.items.products[0].value, r.body.data.moved);
          const u = back && (await press({ op: "set", id: String(saw.id), ...back }));
          if (u?.status === 200) {
            moved(saw.id, u.body.data.moved);
            did.undone++;
          }
        }
      };
      /* his customers: an order, confirmed, then cancelled, brought back or returned */
      const customers = async (rnd: ReturnType<typeof random>) => {
        for (let k = 0; k < 10; k++) {
          const line = async () => {
            const p = await item(s, 1 + rnd(4));
            return { id: p.id, qty: 1 + rnd(3), ...(p.sizes ? { size: p.sizes[rnd(2)].name } : {}), ...(p.colours ? { colour: p.colours[rnd(2)].id } : {}) };
          };
          const o = await order(s, rnd(2) ? [await line()] : [await line(), await line()], rnd(4) ? "cash" : "cliq");
          if (!o) continue;
          did.orders++;
          const go = (to: string, from: string) => step(() => so.setStoreOrderStatus(s.id, o.id, to, from));
          if (rnd(4) === 0) await step(() => so.confirmStoreOrderPayment(s.id, o.id));
          await go("processing", "pending");
          const next = rnd(4);
          if (next < 2) await go("cancelled", "processing");
          if (next === 0) await go("processing", "cancelled");
          if (next < 2) continue;
          await go("delivered", "processing");
          const { rows: at } = await pool.query(`SELECT items FROM store_orders WHERE id = $1`, [o.id]);
          const lines = (at[0].items as { qty: number }[]).map((it, i) => ({ i, q: rnd(2) ? it.qty : 1 }));
          const asked = await rt.askReturn({ accountId: s.id, source: "store", number: o.number }, { lines, reason: "damaged" }, "merchant");
          if (asked.result !== "ok") continue;
          const received = await step(() => rt.receiveReturn(s.id, asked.id, lines.map(() => true)));
          if (received.result === "ok" || way !== "once") did.returns++;
        }
      };
      /* an order of his own takes its pieces, gives them back, and takes them again */
      const own = async (rnd: ReturnType<typeof random>) => {
        for (let k = 0; k < 5; k++) {
          const p = await item(s, 1 + rnd(4));
          let lines: OrderLine[] = [{ at: 0, id: p.id, name: p.name, qty: 1 + rnd(4), took: 0, ...(p.sizes ? { size: p.sizes[rnd(2)].name } : {}), ...(p.colours && rnd(3) ? { colour: { id: p.colours[0].id, ar: "", en: "c1" } as never } : {}) }];
          for (let i = 0; i <= rnd(3); i++) {
            const take = i % 2 === 0;
            const r = await press({ op: "order-stock", id: `order-${1001 + k}`, take, lines });
            if (r.status !== 200) {
              expect(r.body.result).toBe("short");
              break;
            }
            lines = r.body.data.lines;
            did.own++;
            for (const l of lines) for (const [c, x] of Object.entries(l.tookColours ?? { [String((l.colour as { id?: string } | undefined)?.id ?? "")]: l.took })) add(cell(l.id, l.size ?? "", c), take ? -x : x);
          }
        }
      };
      await Promise.all([page(random(seed)), page(random(seed + 1)), customers(random(seed + 2)), customers(random(seed + 3)), own(random(seed + 4))]);

      const held = (await pool.query(`SELECT items FROM store_orders WHERE account_id = $1 AND stock_taken AND status NOT IN ('cancelled', 'refunded')`, [s.id])).rows.flatMap((r) => r.items as { id: number; size?: string; colour?: { id: string }; took?: number }[]);
      for (const it of held) add(cell(it.id, it.size ?? "", it.colour?.id ?? ""), -(it.took ?? 0));
      const end = await sums(s);
      expect(Object.fromEntries(end), `${way} ${seed}`).toEqual(Object.fromEntries(ledger));
      /* never below none, and the stock history adds up to the same */
      const lines = await history(s);
      expect(Math.min(...end.values(), ...lines.map((x) => x.after ?? 0))).toBeGreaterThanOrEqual(0);
      const told = new Map(start);
      for (const x of lines) told.set(cell(x.id, x.size, x.colour), (told.get(cell(x.id, x.size, x.colour)) ?? 0) + x.by);
      expect(Object.fromEntries(told), `history ${way} ${seed}`).toEqual(Object.fromEntries(end));
      return did;
    }

    it.each<Way>(["once", "twice", "lost"])("every cell is what was there and what each change moved, each asked %s", async (way) => {
      const all = [];
      for (const seed of [20_261_224, 7_001, 90_210]) all.push(await run(seed, way));
      /* each hand really did its part */
      const total = all.reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof typeof b]])) as typeof a);
      for (const [what, times] of Object.entries(total)) if (what !== "refused") expect(times, what).toBeGreaterThan(0);
    }, 240_000);
  });

  /* ---------------- each thing he can do ---------------- */

  const SERVER_SETS = { id: 7, number: 7, created: 1, deletedAt: 1, removed: 1, soldOnline: { "": 5 }, instagram: "17900000000000001", restockPct: 5, quantity: 5, category: "Oud" };
  const live = async (s: Store) => (await rows(s)).filter((p) => !p.deletedAt).map((p) => p.id);
  const sell = async (s: Store, lines?: object[], pay?: string) => {
    const o = await order(s, lines, pay);
    expect(o && (await so.setStoreOrderStatus(s.id, o.id, "processing", "pending"))).toMatchObject({ result: "ok" });
    return o as { id: string; number: number };
  };
  const limit = async (products: number) => {
    const { PLANS_DEFAULT } = await import("@/components/plans");
    await diwan("plans", { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products } } });
  };
  const fresh = (x: object = {}) => addOf(cleanProduct(oud({ name: "New", quantity: 4, ...x })) as Product);
  const TEMP = "naaaaaaaaa";

  it("each of them sent twice at once and again later is done once, with one answer; its Undo puts back what was there", async () => {
    const s = await store([oud(), shirt(), bag({ deletedAt: 1_700_000_100_000 }), shoe()]);
    const was = await rows(s);
    const twice = async (op: object) => {
      const [key, before] = [`products-twice-${++n}`, await rev(s)];
      const [a, b] = await Promise.all([send(s, op, key), send(s, op, key)]);
      const kept = await text(s, "seen-products");
      expect(a.status, JSON.stringify(a.body)).toBe(200);
      expect(b).toEqual(a);
      expect(await send(s, op, key)).toEqual(a);
      expect(await text(s, "seen-products")).toBe(kept);
      expect(await rev(s)).toBe(before + 1);
      return a;
    };
    const same = async (what: string) => expect((await rows(s)).map((p) => cleanProduct(p)), what).toEqual(was.map((p) => cleanProduct(p)));

    const made = await twice({ op: "add", id: TEMP, ...fresh() });
    const item0 = made.body.items.products[0];
    expect(item0).toMatchObject({ id: "5", at: 0, value: { id: 5, name: "New", quantity: 4, restockPct: 100 } });
    expect(made.body.data).toEqual({ moved: [{ by: 4 }] });
    await twice({ op: "remove", id: "5", was: undoAddOf(item0.value) });
    await same("add");

    const saw = await item(s, 2);
    const change = edit(saw, { name: "Tee", sizes: [{ name: "Medium", quantity: 9 }, { name: "L", quantity: 5 }] }, { M: "Medium" });
    const set = await twice(change);
    expect(await stock(s, 2)).toEqual({ Medium: 9, L: 5 });
    const back = undoOf(change as unknown as ProductChange, set.body.items.products[0].value, set.body.data.moved);
    await twice({ op: "set", id: "2", ...back });
    expect(await item(s, 2)).toMatchObject({ name: "Shirt", quantity: 10 });
    expect(await stock(s, 2)).toEqual({ M: 5, L: 5 });
    was[1] = (await rows(s))[1];

    /* sold out, then in colours: its Undo makes it sold out again, not as many as its colours had */
    const out = await store([oud({ quantity: 0 }), shirt({ sizes: [{ name: "M", quantity: 5 }, { name: "L", quantity: 0 }], quantity: 5 })]);
    for (const [id, colours, had] of [[1, [colour("c1", 4), colour("c2", 3)], { all: 0 }], [2, [colour("c1", { M: 2, L: 9 })], { M: 5, L: 0 }]] as const) {
      const c = edit(await item(out, id), { colours });
      const a = await send(out, c);
      expect(a.status).toBe(200);
      expect((await send(out, { op: "set", id: String(id), ...undoOf(c as unknown as ProductChange, a.body.items.products[0].value, a.body.data.moved) })).status).toBe(200);
      expect(await stock(out, id)).toEqual(had);
    }
    expect(await order(out, [{ id: 1, qty: 5 }])).toBeNull();

    for (const [op, undo] of [
      [{ op: "set", id: MANY, ids: [1, 2], set: { hidden: true } }, { op: "set", id: MANY, ids: [1, 2], set: { hidden: false } }],
      [{ op: "bin", id: "1" }, { op: "unbin", id: "1" }],
      [{ op: "bin", id: MANY, ids: [1, 4] }, { op: "unbin", id: MANY, ids: [1, 4] }],
      [{ op: "unbin", id: "3" }, { op: "bin", id: "3" }],
      [{ op: "remove", id: "3" }, { op: "restore", id: "3" }],
      [{ op: "remove", id: MANY, ids: [3] }, { op: "restore", id: MANY, ids: [3] }],
    ]) {
      await twice(op);
      await twice(undo);
      /* (when it was put in the bin is new) */
      if (op.op === "unbin") was[2] = (await rows(s))[2];
      await same(JSON.stringify(op));
    }
    const line = { at: 0, id: 1, name: "Oud", qty: 3, took: 0 };
    const took = await twice({ op: "order-stock", id: "order-1001", take: true, lines: [line] });
    expect([took.body.data.lines, await stock(s)]).toEqual([[{ ...line, took: 3 }], { all: 7 }]);
    await twice({ op: "order-stock", id: "order-1001", take: false, lines: took.body.data.lines });
    await same("order-stock");
    expect(await send(s, { op: "order-stock", id: "order-1001", take: true, lines: [{ ...line, qty: 11 }] })).toEqual({ status: 409, body: { result: "short", id: "order-1001", short: [{ name: "Oud", qty: 11 }] } });
  }, 60_000);

  it("whose answer gets lost after it was kept, or that stopped before, is there once when it is asked again", async () => {
    const s = await store([oud(), shirt()]);
    for (const [k, op] of [{ op: "add", id: TEMP, ...fresh() }, edit(await item(s, 1), { quantity: 8 }), { op: "order-stock", id: "order-1001", take: true, lines: [{ at: 0, id: 1, name: "Oud", qty: 2, took: 0 }] }, { op: "bin", id: "2" }].entries()) {
      for (const at of ["COMMIT", "INSERT INTO request_answers"]) {
        const [key, before, was] = [`products-lost-${k}-${++n}`, await rev(s), await text(s, "seen-products")];
        /* kept, but nobody hears of it; or not kept at all */
        stop = { at, done: at === "COMMIT" };
        expect((await send(s, op, key).catch(() => ({ status: 503 }))).status).toBeGreaterThanOrEqual(500);
        expect(stop).toBeNull();
        expect(await rev(s), at).toBe(at === "COMMIT" ? before + 1 : before);
        if (at !== "COMMIT") expect(await text(s, "seen-products")).toBe(was);
        expect((await send(s, op, key)).status, `${k} ${at}`).toBe(200);
        expect(await rev(s)).toBe(before + 1);
        /* made ready for the second time */
        if (at === "COMMIT") {
          await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, was]);
          await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = 'seen-product-last-id'`, [s.id]);
        }
      }
    }
    expect(await stock(s)).toEqual({ all: 6 });
    expect((await rows(s)).map((p) => [p.id, !!p.deletedAt])).toEqual([[3, false], [1, false], [2, true]]);
  }, 60_000);

  it("two at the same moment: one field is one's, two fields are both's, one cell takes both, and two new ones get two ids", async () => {
    const s = await store([oud(), shirt()], {}, "basic");
    const saw = await item(s, 1);
    const said = async (...ops: object[]) => (await Promise.all(ops.map((op) => send(s, op)))).map((r) => r.body.result).sort();
    expect(await said(edit(saw, { name: "One" }), edit(saw, { name: "Two" }))).toEqual(["changed", "ok"]);
    expect(await said(edit(saw, { brand: "Bastah" }), edit(saw, { cost: 4 }))).toEqual(["ok", "ok"]);
    expect(await item(s, 1)).toMatchObject({ brand: "Bastah", cost: 4 });
    expect(await said(edit(saw, { quantity: 12 }), edit(saw, { quantity: 7 }))).toEqual(["ok", "ok"]);
    expect(await stock(s)).toEqual({ all: 9 });
    expect(await said({ op: "add", id: TEMP, ...fresh() }, { op: "add", id: "nbbbbbbbbb", ...fresh() })).toEqual(["ok", "ok"]);
    expect((await live(s)).sort()).toEqual([1, 2, 3, 4]);
    /* a place in the plan for one of two, whichever way they come */
    await limit(5);
    await send(s, { op: "bin", id: "2" });
    await limit(4);
    expect(await said({ op: "add", id: "nccccccccc", ...fresh() }, { op: "unbin", id: "2" })).toEqual(["ok", "plan"]);
    /* a size gets a new name while an order asks for the old one */
    await limit(10);
    await send(s, { op: "unbin", id: "2" });
    const o = (await order(s, [{ id: 2, qty: 2, size: "M" }])) as { id: string };
    await Promise.all([send(s, edit(await item(s, 2), { sizes: [{ name: "Medium", quantity: 5 }, { name: "L", quantity: 5 }] }, { M: "Medium" })), so.setStoreOrderStatus(s.id, o.id, "processing", "pending")]);
    expect(await stock(s, 2)).toEqual({ Medium: 3, L: 5 });
    await so.setStoreOrderStatus(s.id, o.id, "cancelled", "processing");
    expect(await stock(s, 2)).toEqual({ Medium: 5, L: 5 });
  }, 60_000);

  it("orders while he types: saw 10, typed 8, 3 sold is 5; the cancel gives its 3 back", async () => {
    const s = await store();
    const saw = await item(s, 1);
    const o = await sell(s);
    const r = await send(s, edit(saw, { quantity: 8 }));
    expect([r.body.data.moved, await stock(s)]).toEqual([[{ by: -2 }], { all: 5 }]);
    await so.setStoreOrderStatus(s.id, o.id, "cancelled", "processing");
    expect(await stock(s)).toEqual({ all: 8 });
    /* a new one that sold since is not taken back by its Undo */
    const made = await send(s, { op: "add", id: TEMP, ...fresh() });
    const { value } = made.body.items.products[0];
    await sell(s, [{ id: value.id, qty: 1 }]);
    expect((await send(s, { op: "remove", id: String(value.id), was: undoAddOf(value) })).body.result).toBe("changed");
  });

  it("an order while he puts it in colours: told with what is there now, and the order's pieces stay sold until he saves again", async () => {
    const s = await store([oud()]);
    const now = { colours: [colour("c1", 5), colour("c2", 5)] };
    const c = edit(await item(s, 1), now);
    const o = await order(s, [{ id: 1, qty: 2 }]);
    await so.setStoreOrderStatus(s.id, o!.id, "processing", "pending");
    const r = await send(s, c);
    expect([r.status, r.body.result, r.body.items.products[0].value.quantity]).toEqual([409, "changed", 8]);
    expect(await stock(s)).toEqual({ all: 8 });
    expect((await send(s, edit(await item(s, 1), { colours: [colour("c1", 5), colour("c2", 3)] }))).status).toBe(200);
    expect(await stock(s)).toEqual({ c1: 5, c2: 3 });
    /* not a number, not a cell: no change at all */
    expect((await send(s, { ...c, stockWas: [{ was: "10" }] })).status).toBe(400);
  });
  it("over his plan nothing comes in, and nothing of it is kept; what he has stays his to change", async () => {
    await limit(2);
    const s = await store([oud(), shirt(), bag({ deletedAt: 1_700_000_100_000 }), shoe({ deletedAt: 1_700_000_100_000 })], {}, "basic");
    const no = { status: 409, body: { result: "plan", limit: 2 } };
    expect(await send(s, { op: "add", id: TEMP, ...fresh() })).toEqual(no);
    expect(await send(s, { op: "unbin", id: "3" })).toEqual(no);
    await send(s, { op: "bin", id: "1" });
    expect(await send(s, { op: "unbin", id: MANY, ids: [1, 3] })).toEqual(no);
    expect(await live(s)).toEqual([2]);
    expect(await text(s, "seen-product-last-id")).toBeNull();
    expect((await send(s, { op: "unbin", id: MANY, ids: [1] })).status).toBe(200);
    /* a plan with less takes nothing */
    await limit(1);
    expect((await send(s, edit(await item(s, 1), { price: 12, quantity: 20 }))).status).toBe(200);
    expect((await send(s, { op: "set", id: MANY, ids: [1, 2], set: { hidden: true } })).status).toBe(200);
    expect(await live(s)).toEqual([1, 2]);
    expect((await send(s, { op: "unbin", id: "3" })).body).toEqual({ result: "plan", limit: 1 });
    /* one out and one in is no more than before */
    expect((await send(s, [{ op: "bin", id: "1" }, { op: "unbin", id: "3" }])).status).toBe(200);
    expect(await live(s)).toEqual([2, 3]);
  }, 60_000);

  it("what Diwan has off is not taken from a page, and a product in colours keeps its stock", async () => {
    const s = await store([oud({ lowAt: 2 }), bag()]);
    const [plain, inColours] = [await item(s, 1), await item(s, 3)];
    await diwan("product_alerts", { on: false });
    await diwan("product_colours", { on: false });
    expect((await send(s, edit(plain, { lowAt: 9, name: "Musk", colours: [colour("c9", 3)] }))).status).toBe(200);
    expect(await item(s, 1)).toMatchObject({ name: "Musk", lowAt: 2 });
    expect((await item(s, 1)).colours).toBeUndefined();
    expect((await send(s, edit(inColours, { price: 7, colours: [colour("c1", 1)] }))).status).toBe(200);
    expect([(await item(s, 3)).price, await stock(s, 3)]).toEqual([7, { c1: 5, c2: 5 }]);
    const r = await send(s, { op: "order-stock", id: "order-1001", take: true, lines: [{ at: 0, id: 3, name: "Bag", qty: 2, took: 0 }] });
    expect([r.body.data.lines[0].took, await stock(s, 3)]).toEqual([0, { c1: 5, c2: 5 }]);
    const made = await send(s, { op: "add", id: TEMP, ...fresh({ lowAt: 9, colours: [colour("c1", 9), colour("c2", 6)] }) });
    expect(made.body.items?.products[0].value).toMatchObject({ lowAt: 3, lowBy: "whatsapp", quantity: 15 });
  }, 60_000);

  it("what only the server sets is never taken from a page, nor half a group, nor a picture's data", async () => {
    const s = await store([oud(), bag()]);
    const [was, before] = [await text(s, "seen-products"), await rev(s)];
    const add = fresh();
    for (const [f, v] of Object.entries(SERVER_SETS)) {
      expect((await send(s, { op: "set", id: "1", was: { [f]: null }, set: { [f]: v } })).body, f).toEqual({ result: "invalid" });
      expect((await send(s, { op: "add", id: TEMP, ...add, value: { ...add.value, [f]: v } })).body, f).toEqual({ result: "invalid" });
    }
    const p = await item(s, 1);
    expect((await send(s, { op: "set", id: "1", was: { price: 10 }, set: { price: 5 } })).status).toBe(400);
    expect((await send(s, { op: "set", id: "1", was: {}, set: {}, stock: [{ was: 10, set: -1 }] })).status).toBe(400);
    const change = edit(await item(s, 3), { colourPics: true, colours: [{ ...colour("c1", 5), images: [PIC] }, colour("c2", 5)] }) as unknown as { set: { colours: { images: string[] }[] } };
    change.set.colours[0].images = ["data:image/png;base64,AAAA"];
    expect((await send(s, change)).body).toEqual({ result: "picture" });
    /* what the form asks for */
    for (const [to, why] of [[{ name: "x" }, "name"], [{ price: null }, "price"], [{ images: [] }, "images"]] as const) expect((await send(s, edit(p, to))).body, why).toEqual({ result: "invalid", id: "1", why });
    expect((await send(s, { op: "add", id: TEMP, ...fresh({ kind: "clothing", sizes: [] }) })).body).toMatchObject({ result: "invalid", why: "sizes" });
    const sized = edit(p, { kind: "clothing", sizes: [{ name: "M", quantity: 1 }] }) as unknown as { set: { sizes: string[] } };
    expect((await send(s, { ...sized, set: { ...sized.set, sizes: ["M", "m"] } })).body).toEqual({ result: "size-twice", id: "1" });
    expect([await text(s, "seen-products"), await rev(s)]).toEqual([was, before]);
    /* and one imported with no price: hidden, changed, and shown once it has one */
    const i = await store([oud({ price: null, hidden: true })]);
    expect((await send(i, edit(await item(i, 1), { brand: "B" }))).status).toBe(200);
    expect((await send(i, edit(await item(i, 1), { hidden: false }))).body).toMatchObject({ result: "invalid", why: "price" });
    expect((await send(i, edit(await item(i, 1), { hidden: false, price: 5 }))).status).toBe(200);
  }, 60_000);

  it("a field he empties stays empty", async () => {
    const full = { sale: 5, nameAr: "عود", description: "D", descriptionAr: "و", notes: "N", notesAr: "م", badge: "B", badgeAr: "ش", focus: { x: 1, y: 2 }, sku: "S1", categories: ["Oud"], vatBp: 400, cost: 4, brand: "Br", lowAt: 3, restockMin: 9, featured: true, hidden: true, alertsOff: true };
    const s = await store([oud(full), shirt({ sizeChart: PIC, skus: { "z:m": "M1" } }), bag({ colourPics: true })]);
    const p = await item(s, 1);
    for (const [f, v] of Object.entries(full)) {
      const none = Array.isArray(v) ? [] : typeof v === "boolean" ? false : typeof v === "string" ? "" : undefined;
      const r = await send(s, edit(await item(s, 1), { [f]: none, ...(f === "categories" ? { category: "" } : {}) }));
      expect(r.status, `${f} ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
      const now = (await item(s, 1)) as unknown as Row;
      expect(now[f], f).not.toEqual((p as unknown as Row)[f]);
    }
    expect((await send(s, edit(await item(s, 2), { sizeChart: undefined, skus: undefined }))).status).toBe(200);
    expect((await send(s, edit(await item(s, 3), { colours: undefined, colourPics: undefined, quantity: 4 }))).status).toBe(200);
    expect([(await item(s, 2)).sizeChart, (await item(s, 2)).skus, (await item(s, 3)).colours, await stock(s, 3)]).toEqual([undefined, undefined, undefined, { all: 4 }]);
  }, 60_000);

  it("a thousand at once is one change, and says each that was not simply done", async () => {
    const many = Array.from({ length: 1000 }, (_, i) => oud({ id: i + 1, name: `Oud ${i}`, hidden: true, ...(i === 7 ? { price: null } : i === 8 ? { hidden: false } : {}) }));
    const s = await store(many);
    const ids = [...many.map((p) => p.id), 5000];
    const op = { op: "set", id: MANY, ids, set: { hidden: false } };
    const r = await send(s, op, "products-bulk-key-1");
    expect([r.status, r.body.outcomes, await rev(s)]).toEqual([200, { price: ["8"], already: ["9"], gone: ["5000"] }, 1]);
    expect((await rows(s)).filter((p) => p.hidden)).toHaveLength(1);
    expect(await send(s, op, "products-bulk-key-1")).toEqual(r);
    /* the most there can be, all of them saying the same */
    const none = Array.from({ length: 5000 }, (_, i) => 100_000 + i);
    const g = await send(s, { op: "bin", id: MANY, ids: none }, "products-bulk-key-2");
    expect([g.status, g.body.outcomes.gone.length]).toEqual([200, 5000]);
    expect(await send(s, { op: "bin", id: MANY, ids: none }, "products-bulk-key-2")).toEqual(g);
    expect((await send(s, { op: "bin", id: MANY, ids: [...none, 1] })).status).toBe(400);
  }, 60_000);

  it("the biggest product there can be: its answer is kept, and the same again changes nothing", async () => {
    const sizes = Array.from({ length: 30 }, (_, i) => ({ name: `Size no. ${i}`, quantity: 12 }));
    const colours = Array.from({ length: 12 }, (_, i) => colour(`c${i}`, Object.fromEntries(sizes.map((z) => [z.name, 1]))));
    const soldOnline = Object.fromEntries(sizes.flatMap((z) => colours.map((c) => [`${z.name}#${c.id}`, 3])));
    const s = await store([shirt({ sizes, colours, soldOnline, description: "x".repeat(2000), skus: Object.fromEntries(sizes.flatMap((z) => colours.map((c) => [`${z.name.toLowerCase()}#${c.id}`, `SKU-${z.name}-${c.id}`]))) })]);
    const saw = await item(s, 2);
    const r = await send(s, edit(saw, { colours: saw.colours?.map((c) => ({ ...c, sizes: Object.fromEntries(Object.keys(c.sizes ?? {}).map((z) => [z, 4])) })) }), "products-big-key-1");
    expect(r.status).toBe(200);
    expect(r.body.data.moved).toHaveLength(360);
    const now = await text(s, "seen-products");
    expect(await send(s, edit(saw, { colours: saw.colours?.map((c) => ({ ...c, sizes: Object.fromEntries(Object.keys(c.sizes ?? {}).map((z) => [z, 4])) })) }), "products-big-key-1")).toEqual(r);
    expect(await text(s, "seen-products")).toBe(now);
  }, 60_000);

  it("the history has a line for each stock that changed, and every way stock moves gives the store's next number", async () => {
    const s = await store([oud(), shirt(), bag()]);
    await send(s, edit(await item(s, 2), { name: "Tee", sizes: [{ name: "M", quantity: 5 }, { name: "L", quantity: 2 }] }));
    await send(s, edit(await item(s, 1), { name: "Only words" }));
    await send(s, { op: "add", id: TEMP, ...fresh() });
    await send(s, { op: "bin", id: "3" });
    expect(await history(s)).toEqual([
      { id: 2, size: "L", colour: "", by: -3, after: 2, reason: "edit" },
      { id: 4, size: "", colour: "", by: 4, after: 4, reason: "new" },
      { id: 3, size: "", colour: "c1", by: -5, after: 0, reason: "edit" },
      { id: 3, size: "", colour: "c2", by: -5, after: 0, reason: "edit" },
    ]);
    let at = await rev(s);
    const next = async (what: string) => {
      const now = await rev(s);
      expect(now, what).toBeGreaterThan(at);
      at = now;
    };
    const o = await sell(s);
    await next("confirmed");
    await so.setStoreOrderStatus(s.id, o.id, "delivered", "processing");
    expect(await rev(s)).toBe(at);
    const asked = await rt.askReturn({ accountId: s.id, source: "store", number: o.number }, { lines: [{ i: 0, q: 1 }], reason: "damaged" }, "merchant");
    expect(asked.result === "ok" && (await rt.receiveReturn(s.id, asked.id, [true])).result).toBe("ok");
    await next("returned");
    const c = await sell(s);
    at = await rev(s);
    await so.setStoreOrderStatus(s.id, c.id, "cancelled", "processing");
    await next("cancelled");
    const paid = (await order(s, undefined, "cliq")) as { id: string };
    at = await rev(s);
    expect(await so.confirmStoreOrderPayment(s.id, paid.id)).toMatchObject({ result: "ok", moved: true });
    await next("paid");
    /* one Bastah delivers before he confirmed it */
    const ship = (await order(s)) as { id: string };
    await pool.query(`UPDATE store_orders SET fulfil = 'delivery', ship_by = 'dukkan', ship_state = 'waiting', status = 'shipping' WHERE id = $1`, [ship.id]);
    at = await rev(s);
    const email = `st${++n}@example.test`;
    const staff = String((await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Lina', 'owner', 'none') RETURNING id`, [email])).rows[0].id);
    const { markShipOrder } = await import("../shipOrders");
    const r = new NextRequest(`http://${HOST}/x`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, "x-forwarded-for": "10.8.0.1" } });
    expect(await markShipOrder(r, { id: staff, email, name: "Lina", role: "owner" }, ship.id, { state: "delivered" })).toBe("ok");
    await next("delivered by Bastah");
  }, 60_000);

  it("deleted for good it is nowhere, but its order's pieces go back to it, and it can come back for a day", async () => {
    const cats = [{ id: "a", ar: "", en: "Oud", made: true }, { id: "b", ar: "", en: "Musk", made: true, removed: Date.now() }];
    const s = await store([oud(), shirt()], { "seen-categories": cats }, "basic");
    const o = await sell(s);
    const waiting = (await order(s)) as { id: string };
    await send(s, { op: "bin", id: "1" });
    await send(s, { op: "remove", id: "1" });
    expect((await rows(s)).find((p) => p.id === 1)).toMatchObject({ removed: expect.any(Number), deletedAt: expect.any(Number) });
    const { publicStore } = await import("../publicStore");
    expect(((await publicStore(s.slug)) as unknown as { products: Product[] }).products.map((p) => p.id)).toEqual([2]);
    expect(((await publicStore(s.slug)) as unknown as { categories: { id: string }[] }).categories.map((c) => c.id)).toEqual(["a"]);
    expect(await order(s)).toBeNull();
    /* an order of one that is gone asks for no stock */
    expect(await so.setStoreOrderStatus(s.id, waiting.id, "processing", "pending")).toMatchObject({ result: "ok" });
    await so.setStoreOrderStatus(s.id, o.id, "cancelled", "processing");
    const { stockAt } = await import("../reportData");
    expect(Object.keys(await stockAt(pool as never, s.id, Date.now() + 1000))).toEqual(["2"]);
    const { storeInputs } = await import("../closedMonths");
    expect((await storeInputs(s.id, pool as never)).products.map((p) => p.id)).toEqual([2]);
    await limit(1);
    expect((await send(s, { op: "restore", id: "1" })).status).toBe(200);
    expect(await item(s, 1)).toMatchObject({ quantity: 10, deletedAt: expect.any(Number) });
    /* more than a day after, it goes with the next change, and its number is never given again */
    await send(s, { op: "remove", id: "1" });
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, JSON.stringify((await rows(s)).map((p) => (p.removed ? { ...p, id: 9, removed: Date.now() - 25 * 3_600_000 } : p)))]);
    await limit(9);
    expect((await send(s, { op: "add", id: TEMP, ...fresh() })).body.items.products[0].id).toBe("10");
    expect((await rows(s)).map((p) => p.id)).toEqual([10, 2]);
    expect((await send(s, { op: "restore", id: "9" })).body).toMatchObject({ result: "changed", items: { products: [{ id: "9", value: null }] } });
  }, 60_000);

  it("the Undo of a new product takes none that a customer ordered since, also one with no limit", async () => {
    const s = await store([shirt()]);
    const other = await store([oud()]);
    for (const x of [{ unlimited: true, quantity: 0 }, { quantity: 9 }]) {
      const made = (await send(s, { op: "add", id: TEMP, ...fresh(x) })).body.items.products[0].value as Product;
      /* another store's order of the same number is nothing to it */
      await sell(other, [{ id: 1, qty: 1 }]);
      await sell(s, [{ id: made.id, qty: 2 }]);
      const was = undoAddOf(made);
      expect(await send(s, { op: "remove", id: String(made.id), was })).toMatchObject({ status: 409, body: { result: "changed", items: { products: [{ id: String(made.id), value: { name: "New" } }] } } });
      expect((await rows(s)).some((p) => p.id === made.id)).toBe(true);
    }
    const made = (await send(s, { op: "add", id: TEMP, ...fresh({ unlimited: true, quantity: 0 }) })).body.items.products[0].value as Product;
    expect((await send(s, { op: "remove", id: String(made.id), was: undoAddOf(made) })).status).toBe(200);
    expect((await rows(s)).some((p) => p.id === made.id)).toBe(false);
  }, 60_000);

  it("a categories list still saved as names alone keeps its order in the store", async () => {
    const s = await store([oud({ categories: ["Bags"], category: "Bags" }), shirt({ categories: ["Shoes"], category: "Shoes" })], { "seen-categories": ["Shoes", "Bags"] });
    const { publicStore } = await import("../publicStore");
    expect(((await publicStore(s.slug)) as unknown as { categories: { en: string }[] }).categories.map((c) => c.en)).toEqual(["Shoes", "Bags"]);
  }, 60_000);

  it("a new category goes with its product; with no room for it the product keeps the name", async () => {
    const s = await store([oud()]);
    const cat = (name: string) => ({ op: "add", kind: "categories", id: "nzzzzzzzzz", value: { ar: "", en: name } });
    expect((await send(s, [edit(await item(s, 1), { categories: ["Musk"], category: "Musk" }), cat("Musk")])).status).toBe(200);
    expect(JSON.parse((await text(s, "seen-categories")) ?? "[]")).toEqual([{ id: "nzzzzzzzzz", ar: "", en: "Musk" }]);
    const all = Array.from({ length: 100 }, (_, i) => ({ id: `c${i}`, ar: "", en: `Cat ${i}` }));
    const f = await store([oud()], { "seen-categories": all });
    const r = await send(f, [edit(await item(f, 1), { categories: ["Musk"], category: "Musk" }), cat("Musk")]);
    expect([r.status, r.body.outcomes, (await item(f, 1)).categories]).toEqual([200, { full: ["nzzzzzzzzz"] }, ["Musk"]]);
    /* a product that is refused takes its category with it */
    expect((await send(f, [edit(await item(f, 1), { name: "x" }), cat("Cat 5")])).status).toBe(400);
  });
});
