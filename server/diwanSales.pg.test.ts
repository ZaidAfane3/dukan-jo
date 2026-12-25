/* Diwan's sales and Bastah Ship's list beside the merchant's own figures, on a real Postgres: what he keeps of an order
   whose every piece came back, each sale and refund on its own day, and the courier's state following his status changes.
   The random round does what merchants, customers and staff do in any order and compares the two after every few steps. It
   writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer
   whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_diwan_sales_test npx vitest run server/diwanSales.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { dayNumberStart, jordanDayNumber, storeToday } from "@/components/jordanTime";
import { cleanOrder } from "@/components/records";
import { RETURNS_DEFAULT } from "@/components/returnRules";
import { isTestOrder, refundsIn, salesFigures, type CountedOrder, type Span } from "@/components/storeNumbers";
import { handFactsOf, serverRows, withHandFacts } from "@/components/storeOrderRows";

/* nothing is ever sent from here */
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false }));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const fils = (jod: unknown) => Math.round(Number(jod) * 1000);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe.skipIf(!ok)("Diwan's sales and Bastah Ship beside the merchant's figures, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  const req = (path: string, method = "GET", body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.4.${Math.floor(++ipN / 250)}.${ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");

  type Hand = { id: number; status: string; [k: string]: unknown };
  type Shop = { id: string; slug: string; cookie: string; hand: Hand[] };
  type Order = { id: string; number: number; pay: string };
  async function store(oud = 10, coupons: unknown[] = []): Promise<Shop> {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`d${k}@example.test`, `+9625${k}`])).rows[0].id);
    const slug = `dsl-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, opened_at, plan) VALUES ($1, $2, $2, 9, true, now(), 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, opened_at = now(), plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, phone: "0791234567", done: [true, true, true, true, true, true], pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash", "cliq", "card"], shipping: { mode: "seen", kind: 0, name: "", phone: "0791234567", city: "Amman", address: "Street 1" } };
    const products = [
      { id: 1, name: "Oud", price: oud, quantity: 900, kind: "standard", cost: 4 },
      { id: 2, name: "Musk", price: 5.5, quantity: 900, kind: "standard", cost: 2 },
    ];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}], ["seen-orders", []], ["seen-coupons", coupons]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/"), id);
    return { id, slug, cookie: cookieOf(res), hand: [] };
  }
  async function staff(): Promise<{ id: string; cookie: string }> {
    const id = String((await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`st${++n}@example.test`])).rows[0].id);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), id, "none", true);
    return { id, cookie: cookieOf(res) };
  }
  async function place(s: Shop, lines = [{ id: 1, qty: 3 }], pay = "cash", fulfil = "delivery"): Promise<Order> {
    const { placeStoreOrder } = await import("./storeOrders");
    const customer = { name: "Sara Test", phone: `079${1_000_000 + (++n % 8_999_999)}`, email: "", fulfil, pay, ...(fulfil === "delivery" ? { city: "Amman", address: "Street 9" } : {}) };
    const r = await placeStoreOrder(s.slug, { lines, customer, lang: "en" });
    expect(r, JSON.stringify(r)).toMatchObject({ status: 200 });
    const { rows } = await pool.query(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id]);
    return { id: String(rows[0].id), number: Number(rows[0].number), pay };
  }
  const setTo = async (s: Shop, o: Order, status: string) => (await (await import("./storeOrders")).setStoreOrderStatus(s.id, o.id, status)).result;
  const paid = async (s: Shop, o: Order) => (await (await import("./storeOrders")).confirmStoreOrderPayment(s.id, o.id)).result;
  const step = async (s: Shop, id: string, body: unknown) => (await (await import("@/app/api/returns/[id]/route")).POST(req(`/api/returns/${id}`, "POST", body, s.cookie), { params: Promise.resolve({ id }) })).status;
  /* a return the whole way; `share` of the offer is given back (1: all of it) */
  async function giveBack(s: Shop, source: "store" | "hand", number: number, lines: { i: number; q: number }[], share: number): Promise<boolean> {
    const { askReturn } = await import("./returns");
    const a = await askReturn({ accountId: s.id, source, number }, { lines, reason: "damaged" }, "merchant");
    if (a.result !== "ok") return false;
    await step(s, a.id, { step: "accept" });
    /* not delivered, or not paid: refused, and the request goes */
    if ((await step(s, a.id, { step: "receive", stock: lines.map(() => true) })) !== 200) {
      expect(await step(s, a.id, { step: "refuse", reason: "Not delivered" })).toBe(200);
      return false;
    }
    const list = (await (await (await import("@/app/api/returns/route")).GET(req("/api/returns", "GET", undefined, s.cookie))).json()).list as { id: string; offer: number }[];
    const offer = list.find((x) => String(x.id) === String(a.id))!.offer;
    expect(await step(s, a.id, { step: "refund", amount: Math.round(offer * share * 1000) / 1000, pay: "cash" })).toBe(200);
    return true;
  }
  /* his own orders, written as his steps write them (server/store/ownOrders.ts): the list, each step's history and refund,
     and the shop's row */
  async function saveHand(s: Shop) {
    const { noteStatusMove } = await import("./reportData");
    const { savedValue } = await import("./store/values");
    const was = new Map((JSON.parse((await savedValue(pool, s.id, "seen-orders"))!) as Hand[]).map((o) => [o.id, o.status]));
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-orders'`, [s.id, JSON.stringify(s.hand)]);
    for (const o of s.hand) await noteStatusMove(pool as never, { accountId: s.id, orderNo: o.id, from: was.get(o.id) ?? null, to: o.status, actor: "merchant", total: Number(o.total) });
    await (await import("./shops")).syncShop(s.id);
  }
  /* everything the store has happened `days` earlier */
  async function earlier(s: Shop, days: number) {
    for (const [table, cols] of [
      ["store_orders", ["created_at", "updated_at", "delivered_at", "first_delivered_at"]],
      ["order_status_history", ["changed_at"]],
      ["order_refunds", ["refunded_at", "undone_at"]],
      ["order_returns", ["created_at", "refunded_at"]],
    ] as const) await pool.query(`UPDATE ${table} SET ${cols.map((c) => `${c} = ${c} - make_interval(days => $2)`).join(", ")} WHERE account_id = $1`, [s.id, days]);
    if (!s.hand.length) return;
    s.hand = s.hand.map((o) => ({ ...o, created: (o.created as number) - days * 86_400_000 }));
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-orders'`, [s.id, JSON.stringify(s.hand)]);
  }

  /* the merchant's own figures: what customers paid less what went back, as his pages work them out */
  async function merchant(s: Shop) {
    const { GET } = await import("@/app/api/orders/route");
    const b = await (await GET(req("/api/orders?all=1", "GET", undefined, s.cookie))).json();
    const page = serverRows(b.orders) as CountedOrder[];
    const hand = withHandFacts(s.hand.flatMap((o) => cleanOrder(o) ?? []) as CountedOrder[], handFactsOf(b.handFacts));
    const kept = (rows: CountedOrder[], span: Span) => fils(salesFigures(rows, [], span).charged) - fils(refundsIn(rows, span).amount);
    const ever = { from: 0, to: Date.now() + 86_400_000 };
    const real = page.filter((o) => !isTestOrder(o));
    const counts = { orders: real.length, delivered: real.filter((o) => o.status === "delivered").length, wallet: fils(salesFigures(page, [], ever).charged) };
    return { counts, page: kept(page, ever), hand: kept(hand, ever), day: (d: number) => kept(page, { from: dayNumberStart(d), to: dayNumberStart(d + 1) }) };
  }
  const shopPage = async (s: Shop, cookie: string) => {
    const { GET } = await import("@/app/api/diwan/shops/[id]/route");
    const b = await (await GET(req(`/api/diwan/shops/${s.id}`, "GET", undefined, cookie), { params: Promise.resolve({ id: s.id }) })).json();
    return { page: fils(b.shop.store_sales), hand: fils(b.shop.hand_sales), all: fils(b.shop.total_sales) };
  };
  /* the same orders counted by the queries: Diwan's and the plans' orders, the Bastah Card's, and the Wallet's sales */
  const counts = async (s: Shop) => {
    const { STORE_ORDERS_SQL } = await import("./orderSql");
    const { deliveredCount, walletOf } = await import("./wallet");
    const { rows } = await pool.query(`SELECT so.n FROM shops s LEFT JOIN LATERAL ${STORE_ORDERS_SQL("s")} so ON true WHERE s.account_id = $1`, [s.id]);
    const wallet = await walletOf(s.id, storeToday(new Date(Date.now() - 300 * 86_400_000)), storeToday());
    return { orders: Number(rows[0].n), delivered: await deliveredCount(s.id), wallet: fils(wallet.period.sales) };
  };
  const overview = async (cookie: string, period: string) => {
    const { GET } = await import("@/app/api/diwan/overview/route");
    const res = await GET(req(`/api/diwan/overview?period=${period}`, "GET", undefined, cookie));
    expect(res.status).toBe(200);
    const x = (await res.json()).sales as { total: string; bars: { total: string }[] };
    const bars = x.bars.map((b) => fils(b.total));
    expect(fils(x.total)).toBe(bars.reduce((a, v) => a + v, 0));
    return bars;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    for (const [key, value] of [["order_returns", RETURNS_DEFAULT], ["payment_methods", { cod: { on: true }, cliq: { on: true }, card: { on: true } }]] as const)
      await pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);
  }, 60_000);

  it("every piece came back for less than the total: Diwan keeps what the merchant kept, his own orders too", async () => {
    const [s, st] = [await store(), await staff()];
    const o = await place(s, [{ id: 1, qty: 1 }]);
    const total = fils((await pool.query(`SELECT total FROM store_orders WHERE id = $1`, [o.id])).rows[0].total);
    for (const x of ["processing", "delivered"]) await setTo(s, o, x);
    await giveBack(s, "store", o.number, [{ i: 0, q: 1 }], 0.5);
    s.hand = [{ id: 90001, customer: "H", phone: "0790000000", total: 20, status: "delivered", channel: 0, pay: "cash", items: [{ id: 1, name: "Oud", qty: 2, price: 10, cost: 4 }], created: Date.now() }];
    await saveHand(s);
    expect(await giveBack(s, "hand", 90001, [{ i: 0, q: 2 }], 0.75)).toBe(true);
    expect((await shopPage(s, st.cookie)).hand).toBe(5000);
    s.hand[0].status = "refunded";
    await saveHand(s);
    const [m, d] = [await merchant(s), await shopPage(s, st.cookie)];
    expect(m.page).toBe(total - 5000);
    expect(m.hand).toBe(5000);
    expect(d).toEqual({ page: m.page, hand: m.hand, all: m.page + m.hand });
    /* any other refund, and a cancel, keep nothing */
    const [a, b] = [await place(s), await place(s)];
    for (const x of [a, b]) for (const y of ["processing", "delivered"]) await setTo(s, x, y);
    await giveBack(s, "store", a.number, [{ i: 0, q: 1 }], 0.5);
    await setTo(s, a, "refunded");
    await setTo(s, b, "cancelled");
    expect((await shopPage(s, st.cookie)).page).toBe(total - 5000);
    expect((await merchant(s)).page).toBe(total - 5000);
  }, 60_000);

  it("a sale counts on the day it became one and a refund on its own day, and a past day stays as it was", async () => {
    const [s, st] = [await store(), await staff()];
    const before = await overview(st.cookie, "30");
    const got = async () => (await overview(st.cookie, "30")).map((v, i) => v - before[i]).flatMap((v, i) => (v ? [[29 - i, v]] : []));
    const o = await place(s, [{ id: 1, qty: 3 }], "cash", "pickup");
    const c = await place(s, [{ id: 1, qty: 1 }], "cliq", "pickup");
    expect(await got()).toEqual([]);
    await earlier(s, 40);
    await setTo(s, o, "delivered");
    expect(await paid(s, c)).toBe("ok");
    expect(await got()).toEqual([[0, 40_000]]);
    await earlier(s, 5);
    await giveBack(s, "store", o.number, [{ i: 0, q: 1 }], 1);
    expect(await got()).toEqual([[5, 40_000], [0, -10_000]]);
    await earlier(s, 2);
    await setTo(s, o, "cancelled");
    await setTo(s, c, "refunded");
    expect(await got()).toEqual([[7, 40_000], [2, -10_000], [0, -30_000]]);
    /* an undo the same day leaves nothing of it */
    await setTo(s, c, "processing");
    expect(await got()).toEqual([[7, 40_000], [2, -10_000], [0, -20_000]]);
    /* refunded, the refund undone, then every piece came back for half: each refund on its own day, half kept */
    const back = await place(s, [{ id: 1, qty: 1 }], "cash", "pickup");
    for (const x of ["delivered", "refunded"]) await setTo(s, back, x);
    await setTo(s, back, "delivered");
    await giveBack(s, "store", back.number, [{ i: 0, q: 1 }], 0.5);
    expect((await got()).at(-1)).toEqual([0, -15_000]);
    /* an order from before its history was kept: a sale on the day it was placed */
    await pool.query(`INSERT INTO store_orders (account_id, number, created_at, status, subtotal, total, customer_name, payment_method, payment_status) VALUES ($1, 77001, now() - interval '3 days', 'delivered', 9, 9, 'C', 'cash', 'paid')`, [s.id]);
    expect(await got()).toEqual([[7, 40_000], [3, 9_000], [2, -10_000], [0, -15_000]]);
  }, 60_000);

  it("Bastah Ship's state follows the merchant's status, both ways, and staff hear of one to deliver again", async () => {
    const [s, st] = [await store(), await staff()];
    const { markShipOrder } = await import("./shipOrders");
    const { badgeCounts, markSeen } = await import("./badges");
    const me = (await pool.query(`SELECT * FROM staff WHERE id = $1`, [st.id])).rows[0] as import("./staff").Staff;
    const look = () => markSeen(me, "ship");
    const news = async () => (await badgeCounts(me)).ship ?? 0;
    const state = async (o: Order) => {
      const r = (await pool.query(`SELECT ship_state, ship_note, ship_staff, ship_at FROM store_orders WHERE id = $1`, [o.id])).rows[0];
      return [r.ship_state, !!r.ship_note, !!r.ship_staff, !!r.ship_at];
    };
    const mark = (o: Order, body: Record<string, unknown>) => markShipOrder(req("/", "POST", {}, st.cookie), me, o.id, body);
    const waiting = ["waiting", false, false, false];

    const o = await place(s);
    await setTo(s, o, "shipping");
    await look();
    await setTo(s, o, "delivered");
    expect(await state(o)).toEqual(["delivered", false, false, true]);
    await setTo(s, o, "shipping");
    expect(await state(o)).toEqual(waiting);
    expect(await news()).toBe(1);
    await look();
    /* staff's mark and reason go once it starts again, and stay while nothing brought it back */
    expect(await mark(o, { state: "failed", note: "Nobody home" })).toBe("ok");
    await setTo(s, o, "processing");
    expect(await state(o)).toEqual(["failed", true, true, true]);
    await setTo(s, o, "cancelled");
    expect(await state(o)).toEqual(["failed", true, true, true]);
    await setTo(s, o, "pending");
    expect(await state(o)).toEqual(waiting);
    expect(await news()).toBe(1);
    /* delivered by Bastah: its own mark stays through a refund and back to delivered */
    expect(await mark(o, { state: "delivered" })).toBe("ok");
    await setTo(s, o, "refunded");
    await setTo(s, o, "delivered");
    expect(await state(o)).toEqual(["delivered", false, true, true]);
    /* the customer collects it: Bastah Ship has nothing to do with it */
    const p = await place(s, [{ id: 1, qty: 1 }], "cash", "pickup");
    for (const x of ["delivered", "processing"]) {
      await setTo(s, p, x);
      expect(await state(p)).toEqual(waiting);
    }
    await look();
    await setTo(s, p, "delivered");
    await setTo(s, p, "shipping");
    expect(await news()).toBe(0);
  }, 60_000);

  it("Bastah Ship: a mark never goes over another staff member's, and the merchant hears of a failed one once", async () => {
    const [s, st] = [await store(), await staff()];
    const { markShipOrder } = await import("./shipOrders");
    const me = (await pool.query(`SELECT * FROM staff WHERE id = $1`, [st.id])).rows[0] as import("./staff").Staff;
    const o = await place(s);
    await setTo(s, o, "shipping");
    const mark = (body: Record<string, unknown>) => markShipOrder(req("/", "POST", {}, st.cookie), me, o.id, body);
    const now = async () => (await pool.query(`SELECT ship_state, status FROM store_orders WHERE id = $1`, [o.id])).rows[0];
    const bells = async () => (await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE account_id = $1 AND kind = 'shipFailed'`, [s.id])).rows[0].n;
    const failed = { state: "failed", note: "Nobody home", was: "waiting" };
    expect([await mark(failed), await mark(failed)]).toEqual(["ok", "ok"]);
    expect(await bells()).toBe(1);
    expect(await mark({ state: "failed", note: "Wrong address", was: "failed" })).toBe("ok");
    expect(await bells()).toBe(2);
    expect(await mark({ state: "delivered", was: "failed" })).toBe("ok");
    /* a list still open from before it was delivered */
    for (const state of ["failed", "waiting"]) expect(await mark({ state, note: "Nobody home", was: state === "failed" ? "waiting" : "failed" })).toBe("changed");
    expect(await now()).toEqual({ ship_state: "delivered", status: "delivered" });
    expect(await bells()).toBe(2);
  }, 60_000);

  it("random orders, moves, payments, returns and days: Diwan and the merchant always say the same", async () => {
    const seed = Number(process.env.DIWAN_SEED) || 20261223;
    const r = rng(seed);
    const pick = <T,>(l: readonly T[]): T => l[Math.floor(r() * l.length)];
    const rounds = Number(process.env.DIWAN_ROUNDS) || 3;
    const seen: Record<string, number> = {};
    for (let round = 0; round < rounds; round++) {
      const st = await staff();
      const before = [await overview(st.cookie, "30"), await overview(st.cookie, "all")];
      /* the second store's prices end on odd fils, a discount takes a share off and a big order's delivery is free */
      const comb = { prod: true, order: true, ship: true };
      const base = { method: "auto", type: 0, limit: 0, used: 0, active: true, comb };
      const shops = [await store(), await store(10.335, [{ ...base, id: "a", name: "A", dtype: "order", kind: "percent", value: 15, minOrder: 11 }, { ...base, id: "s", name: "S", dtype: "ship", kind: "percent", value: 100, minOrder: 25 }])];
      const orders = new Map(shops.map((s) => [s.id, [] as Order[]]));
      const log: string[] = [];
      for (let i = 0; i < 45; i++) {
        const s = pick(shops);
        const mine = orders.get(s.id)!;
        const x = r();
        const tag = `${s.id === shops[0].id ? "A" : "B"}`;
        if (x < 0.22 || !mine.length) {
          const o = await place(s, r() < 0.5 ? [{ id: 1, qty: 1 + Math.floor(r() * 3) }] : [{ id: 1, qty: 1 }, { id: 2, qty: 2 }], pick(["cash", "cash", "cliq", "card"]), pick(["delivery", "pickup"]));
          mine.push(o);
          log.push(`${tag} place ${o.number} ${o.pay}`);
        } else if (x < 0.55) {
          const o = pick(mine);
          const to = pick(["pending", "processing", "shipping", "delivered", "delivered", "delivered", "cancelled", "refunded"]);
          log.push(`${tag} ${o.number} ${to} ${await setTo(s, o, to)}`);
        } else if (x < 0.65) {
          const o = pick(mine);
          log.push(`${tag} ${o.number} paid ${await paid(s, o)}`);
        } else if (x < 0.8) {
          const o = pick(mine);
          const { rows } = await pool.query(`SELECT items FROM store_orders WHERE id = $1`, [o.id]);
          const all = r() < 0.5;
          const lines = (rows[0].items as { qty: number; returned?: number }[]).flatMap((it, k) => {
            const left = it.qty - (it.returned ?? 0);
            return left > 0 && (all || r() < 0.5) ? [{ i: k, q: all ? left : 1 }] : [];
          });
          if (lines.length) log.push(`${tag} ${o.number} back ${JSON.stringify(lines)} ${await giveBack(s, "store", o.number, lines, pick([1, 1, 0.8, 0]))}`);
        } else if (x < 0.9) {
          if (s.hand.length && r() < 0.6) {
            const h = pick(s.hand);
            if (r() < 0.4) log.push(`${tag} hand ${h.id} back ${await giveBack(s, "hand", h.id, [{ i: 0, q: 2 }], pick([1, 0.5]))}`);
            h.status = pick(["pending", "processing", "delivered", "delivered", "cancelled", "refunded"]);
            log.push(`${tag} hand ${h.id} ${h.status}`);
          } else s.hand.push({ id: 90_000 + s.hand.length + 1, customer: "H", phone: "0790000000", total: 20, status: pick(["pending", "delivered"]), channel: 0, pay: "cash", items: [{ id: 1, name: "Oud", qty: 2, price: 10, cost: 4 }], created: Date.now() });
          await saveHand(s);
        } else {
          const d = 1 + Math.floor(r() * 9);
          for (const y of shops) await earlier(y, d);
          log.push(`${d} days pass`);
        }
        if (i % 15 !== 14) continue;
        const why = `seed ${seed}, round ${round}\n${log.join("\n")}`;
        const figures: Awaited<ReturnType<typeof merchant>>[] = [];
        for (const y of shops) {
          const [m, d] = [await merchant(y), await shopPage(y, st.cookie)];
          expect({ page: d.page, hand: d.hand }, why).toEqual({ page: m.page, hand: m.hand });
          expect(await counts(y), why).toEqual(m.counts);
          figures.push(m);
        }
        const today = jordanDayNumber(Date.now());
        const bars = (await overview(st.cookie, "30")).map((v, k) => v - before[0][k]);
        expect(bars, why).toEqual(bars.map((_, k) => figures.reduce((a, f) => a + f.day(today - 29 + k), 0)));
        const year = (await overview(st.cookie, "all")).reduce((a, v, k) => a + v - before[1][k], 0);
        expect(year, why).toBe(figures.reduce((a, f) => a + f.page, 0));
        const off = await pool.query(`SELECT number, status, ship_state FROM store_orders WHERE account_id = ANY($1::bigint[]) AND ship_by = 'dukkan' AND (status = 'delivered') <> (ship_state = 'delivered') AND status NOT IN ('cancelled', 'refunded')`, [shops.map((y) => y.id)]);
        expect(off.rows, why).toEqual([]);
      }
      /* the round had every kind of sum in it */
      const { rows } = await pool.query(`SELECT count(*) FILTER (WHERE discount > 0)::int AS cut, count(*) FILTER (WHERE delivery_waived > 0)::int AS free, count(*) FILTER (WHERE status = 'delivered')::int AS sold FROM store_orders WHERE account_id = $1`, [shops[1].id]);
      for (const k of ["cut", "free", "sold"]) seen[k] = (seen[k] ?? 0) + rows[0][k];
    }
    expect(Math.min(seen.cut, seen.free, seen.sold), JSON.stringify(seen)).toBeGreaterThan(0);
  }, 170_000);
});
