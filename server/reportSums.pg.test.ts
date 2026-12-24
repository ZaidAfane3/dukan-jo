/* The sums the database works out itself, beside the same sums made apart in plain code from the rows put in: Diwan's
   sales bars and store totals, a store's visitors (before and after old days are rolled up), its abandoned carts and its
   campaigns. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on
   this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_sums_test npx vitest run server/reportSums.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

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
const DAY = 86_400_000;
/* Jordan is UTC+3 the whole year */
const AMMAN = 3 * 3_600_000;
const dayOf = (t: number) => new Date(t + AMMAN).toISOString().slice(0, 10);
const startOf = (t: number) => Math.floor((t + AMMAN) / DAY) * DAY - AMMAN;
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

describe.skipIf(!ok)("sums made in SQL, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  let n = Date.now() % 1_000_000_000;
  const now = Date.now();
  const r = rng(20261223);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(r() * list.length)];
  /* a moment of the Jordan day `back` days ago, often its very first or last millisecond; never still to come */
  const moment = (back: number) => {
    const from = startOf(now) - back * DAY;
    const x = r();
    return Math.min(now - 1000, x < 0.15 ? from : x < 0.3 ? from + DAY - 1 : from + Math.floor(r() * DAY));
  };
  const store = async () => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`s${k}@example.test`, `+9626${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, published) VALUES ($1, 'S', $2, true) ON CONFLICT (account_id) DO UPDATE SET slug = $2, published = true`, [id, `sum-${k}`]);
    return id;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`w${++n}@example.test`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`, { headers: { host: HOST } }), String(s.rows[0].id), "none", true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("Diwan's sales: each bar, the total and each store's sales, less what returns gave back", async () => {
    const { GET } = await import("@/app/api/diwan/overview/route");
    const ask = async (period: string) => {
      const res = await GET(new NextRequest(`http://${HOST}/api/diwan/overview?period=${period}`, { headers: { host: HOST, origin: `http://${HOST}`, cookie } }));
      expect(res.status).toBe(200);
      const s = (await res.json()).sales as { total: string; bars: { total: string }[] };
      return [...s.bars.map((b) => fils(b.total)), fils(s.total)];
    };
    /* the numbers are over every store: what was there before is taken off */
    const before = { "7": await ask("7"), "30": await ask("30"), all: await ask("all") };
    const stores = [await store(), await store(), await store()];
    type Row = { shop: string; at: number; net: number };
    const sales: Row[] = [];
    for (let i = 0; i < 900; i++) {
      const shop = pick(stores);
      const at = moment(Math.floor(r() * (r() < 0.5 ? 35 : 400)));
      const pay = pick(["cash", "cash", "card", "cliq"]);
      const paid = pick(["test", "paid", "unpaid"]);
      const status = pick(["pending", "processing", "shipping", "delivered", "delivered", "delivered", "cancelled", "refunded"]);
      const total = Math.floor(r() * 90_000);
      const { rows } = await pool.query(
        `INSERT INTO store_orders (account_id, number, created_at, status, subtotal, total, customer_name, payment_method, payment_status) VALUES ($1, $2, $3, $4, $5, $5, 'C', $6, $7) RETURNING id`,
        [shop, i + 1, new Date(at), status, total / 1000, pay, paid],
      );
      /* returns that count, one undone, and an undone refund of the whole order: only the first are taken off, on the
         day they were given (today); the sale stays on the day the order was placed (it has no history) */
      let back = 0;
      for (let k = r() < 0.4 ? 1 + Math.floor(r() * 2) : 0; k > 0; k--) {
        const amount = Math.floor((total - back) * r());
        const undone = r() < 0.3;
        if (!undone) back += amount;
        await pool.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, lines, actor, undone_at) VALUES ($1, $2, $3, 'store', $4, '[]', 'merchant', $5)`, [shop, i + 1, rows[0].id, amount / 1000, undone ? new Date() : null]);
      }
      if (r() < 0.1) await pool.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor, undone_at) VALUES ($1, $2, $3, 'store', $4, 'merchant', now())`, [shop, i + 1, rows[0].id, total / 1000]);
      const sold = pay === "cash" ? status === "delivered" : paid === "paid" && status !== "cancelled" && status !== "refunded";
      if (sold) sales.push({ shop, at, net: total }, { shop, at: now, net: -back });
    }
    for (const [period, count] of [["7", 7], ["30", 30], ["all", 12]] as const) {
      const got = (await ask(period)).map((v, i) => v - before[period][i]);
      const [y, m] = dayOf(now).split("-").map(Number);
      const keys = Array.from({ length: count }, (_, i) =>
        period === "all" ? new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1)).toISOString().slice(0, 7) : dayOf(startOf(now) - (count - 1 - i) * DAY));
      const want = keys.map((k) => sales.filter((s) => dayOf(s.at).startsWith(k)).reduce((a, s) => a + s.net, 0));
      expect(got).toEqual([...want, want.reduce((a, v) => a + v, 0)]);
    }
    const { STORE_ORDERS_SQL } = await import("./orderSql");
    const { rows } = await pool.query(`SELECT s.account_id::text AS id, so.sales FROM shops s LEFT JOIN LATERAL ${STORE_ORDERS_SQL("s")} so ON true WHERE s.account_id = ANY($1::bigint[])`, [stores]);
    expect(Object.fromEntries(rows.map((x) => [x.id, fils(x.sales)]))).toEqual(Object.fromEntries(stores.map((id) => [id, sales.filter((s) => s.shop === id).reduce((a, s) => a + s.net, 0)])));
  }, 60_000);

  it("a store's visitors: every day, source, product and hour, the same before and after old days are rolled up", async () => {
    const id = await store();
    const other = await store();
    const { rollUpVisits, visitStats, shopVisitors30, monthVisitDays } = await import("./storeVisits");
    type V = { at: number; visitor: string; kind: string; product: number | null; source: string; fresh: boolean };
    const list: V[] = [];
    for (let i = 0; i < 1500; i++) {
      const product = r() < 0.4 ? 1 + Math.floor(r() * 6) : null;
      const back = Math.floor(r() * 45);
      const at = moment(back);
      list.push({ at, visitor: `${dayOf(at)}-${Math.floor(r() * 12)}`, kind: product ? "product" : pick(["home", "page", "cart"]), product, source: pick(["whatsapp", "instagram", "google", "direct", "other"]), fresh: r() < 0.5 });
    }
    for (const v of list)
      for (const who of [id, ...(r() < 0.2 ? [other] : [])])
        await pool.query(`INSERT INTO store_visits (account_id, at, visitor, kind, product_id, source, new_visit) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [who, new Date(v.at), v.visitor, v.kind, v.product, v.source, v.fresh]);
    const of = (vs: V[]) => ({ visitors: new Set(vs.map((v) => v.visitor)).size, visits: vs.filter((v) => v.fresh).length, views: vs.length });
    const keys = Array.from({ length: 30 }, (_, i) => dayOf(startOf(now) - (29 - i) * DAY));
    const days = keys.map((day) => ({ day, ...of(list.filter((v) => dayOf(v.at) === day)) }));
    const add = (ds: { visitors: number; visits: number; views: number }[]) => ds.reduce((a, d) => ({ visitors: a.visitors + d.visitors, visits: a.visits + d.visits, views: a.views + d.views }), { visitors: 0, visits: 0, views: 0 });
    const inDays = list.filter((v) => dayOf(v.at) >= keys[0]);
    const tally = (vs: V[], key: (v: V) => string) => vs.reduce<Record<string, number>>((a, v) => ({ ...a, [key(v)]: (a[key(v)] ?? 0) + 1 }), {});
    const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const v of inDays) if (v.fresh) hours[new Date(v.at + AMMAN).getUTCDay()][new Date(v.at + AMMAN).getUTCHours()] += 1;
    const months = Array.from(new Set(list.map((v) => dayOf(v.at)))).filter((d) => d.startsWith(dayOf(now).slice(0, 7)));
    const check = async () => {
      (globalThis as { __dukkanVisitStats?: Map<string, unknown> }).__dukkanVisitStats?.clear();
      const s = await visitStats(id);
      expect(s.days).toEqual(days);
      expect([s.today, s.yesterday, s.week, s.days30]).toEqual([add(days.slice(29)), add(days.slice(28, 29)), add(days.slice(23)), add(days)]);
      expect(s.month).toEqual(add(months.map((d) => of(list.filter((v) => dayOf(v.at) === d)))));
      expect(Object.fromEntries(s.sources.map((x) => [x.source, x.visits]))).toEqual(tally(inDays.filter((v) => v.fresh), (v) => v.source));
      expect(Object.fromEntries(s.products.map((x) => [String(x.id), x.views]))).toEqual(tally(inDays.filter((v) => v.product), (v) => String(v.product)));
      expect(s.weekHours).toEqual(hours);
      expect(Object.fromEntries((s.history ?? []).map((x) => [x.day, x.visits]))).toEqual(tally(list.filter((v) => v.fresh), (v) => dayOf(v.at)));
      expect(await shopVisitors30(pool, id)).toBe(add(days).visitors);
      expect(await monthVisitDays(id, keys[0], keys[29])).toEqual(days.filter((d) => d.views > 0));
    };
    /* visitStats rolls up in the background at most once every 10 minutes: not during the first check */
    (globalThis as { dukkanVisitRollup?: number }).dukkanVisitRollup = Date.now();
    await check();
    expect(await rollUpVisits(pool)).toBeGreaterThan(0);
    await check();
    expect(await rollUpVisits(pool)).toBe(0);
    await check();
  }, 60_000);

  it("a store's abandoned carts: how many, came back, average, open value and reminders, in each range", async () => {
    const id = await store();
    type C = { at: number; total: number; empty: boolean; back: number | null; reminders: number; again: boolean };
    const list: C[] = [];
    for (let i = 0; i < 400; i++) {
      const at = r() < 0.1 ? now - 5 * 60_000 : moment(Math.floor(r() * 40));
      const back = r() < 0.4 ? Math.min(now, at + pick([5, 59, 60, 61, 500]) * 60_000) : null;
      const c: C = { at, total: Math.floor(r() * 80_000), empty: r() < 0.1, back, reminders: r() < 0.3 ? 1 + Math.floor(r() * 3) : 0, again: r() < 0.1 };
      list.push(c);
      await pool.query(
        `INSERT INTO store_carts (account_id, key_hash, items, subtotal, created_at, updated_at, recovered_at, reminders, abandoned_at) VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8)`,
        [id, `k${i}`, c.empty ? "[]" : JSON.stringify([{ id: 1, name: "P", qty: 1, price: 1 }]), c.total / 1000, new Date(at), back === null ? null : new Date(back), c.reminders, c.again ? new Date(at) : null],
      );
    }
    const HOUR = 3_600_000;
    const left = (c: C) => !c.empty && (c.reminders > 0 || c.again || (c.back === null ? c.at < now - HOUR : c.back >= c.at + HOUR));
    const [y, m] = dayOf(now).split("-").map(Number);
    const { listStoreCarts } = await import("./storeCarts");
    for (const [range, from] of [[0, startOf(now) - 6 * DAY], [1, startOf(now) - 29 * DAY], [2, Date.UTC(y, m - 1, 1) - AMMAN]] as const) {
      const want = list.filter((c) => left(c) && c.at >= from);
      const open = want.filter((c) => c.back === null);
      const sum = (cs: C[]) => cs.reduce((a, c) => a + c.total, 0);
      const got = await listStoreCarts(id, range);
      expect([got.count, got.recoveredCarts, got.open, got.reminded, got.notReminded, got.remindersSent]).toEqual([
        want.length, want.length - open.length, open.length, want.filter((c) => c.reminders > 0).length, open.filter((c) => c.reminders === 0).length, want.reduce((a, c) => a + c.reminders, 0),
      ]);
      expect(fils(got.openValue)).toBe(sum(open));
      expect(fils(got.average)).toBe(want.length ? Math.round(sum(want) / want.length) : 0);
      expect(got.recovered).toBe(want.length ? Math.round(((want.length - open.length) * 1000) / want.length) / 10 : 0);
      let seen = got.carts.length;
      for (let next = got.next; next; ) {
        const page = await listStoreCarts(id, range, next);
        seen += page.carts.length;
        next = page.next;
      }
      expect(seen).toBe(want.length);
    }
  }, 60_000);

  it("a store's campaigns: its counts, and who an audience reaches", async () => {
    const id = await store();
    const other = await store();
    const { countAudience, listCampaigns } = await import("./campaigns");
    const { cleanAudience } = await import("@/components/campaignRules");
    let sent = 0;
    let drafts = 0;
    for (let i = 0; i < 45; i++) {
      const status = pick(["draft", "sent", "sent", "failed", "stopped"]);
      const k = status === "draft" ? 0 : Math.floor(r() * 300);
      sent += k;
      if (status === "draft") drafts++;
      for (const who of i % 9 ? [id] : [id, other]) await pool.query(`INSERT INTO store_campaigns (account_id, status, sent, started_at) VALUES ($1, $2, $3, $4)`, [who, status, k, status === "draft" ? null : new Date(now - (i + 5) * DAY)]);
    }
    let page = await listCampaigns(id, null);
    expect([page.stats.total, page.stats.drafts, page.stats.sent]).toEqual([45, drafts, sent]);
    const ids = page.campaigns.map((c) => c.id);
    while (page.next) {
      page = await listCampaigns(id, page.next);
      ids.push(...page.campaigns.map((c) => c.id));
    }
    expect([ids.length, new Set(ids).size]).toEqual([45, 45]);
    /* people: subscribers, buyers (a cancelled or refunded order makes nobody one), or both */
    const people = Array.from({ length: 60 }, (_, i) => ({ email: `p${i}@example.test`, sub: r() < 0.5, orders: [] as number[] }));
    let no = 0;
    for (const p of people) {
      if (p.sub) await pool.query(`INSERT INTO store_signups (account_id, kind, email, email_hash, lang, source) VALUES ($1, 'newsletter', $2, $3, 'ar', 'home')`, [id, p.email, `h-${p.email}`]);
      for (let k = Math.floor(r() * 4); k > 0; k--) {
        const status = pick(["delivered", "pending", "cancelled", "refunded"]);
        const at = moment(Math.floor(r() * 80));
        await pool.query(`INSERT INTO store_orders (account_id, number, created_at, status, subtotal, total, customer_name, customer_email, payment_method) VALUES ($1, $2, $3, $4, 5, 5, 'C', $5, 'cash')`, [id, ++no, new Date(at), status, p.email]);
        if (status !== "cancelled" && status !== "refunded") p.orders.push(at);
      }
    }
    for (const who of ["all", "subscribers", "buyers"])
      for (const minOrders of [0, 2])
        for (const days of [0, 30]) {
          const a = cleanAudience({ who, minOrders, days });
          const want = people.filter((p) => (who === "subscribers" ? p.sub : who === "buyers" ? p.orders.length > 0 : p.sub || p.orders.length > 0) && (a.minOrders <= 1 || p.orders.length >= a.minOrders) && (!a.days || Math.max(0, ...p.orders) >= now - a.days * DAY)).length;
          expect([who, minOrders, days, (await countAudience(id, "email", a)).count]).toEqual([who, minOrders, days, want]);
        }
  }, 60_000);

  it("real checkouts with several discounts, then whole lines returned: the offer is what was paid for them, and Reports says the same", async () => {
    const id = await store();
    const slug = String((await pool.query(`SELECT slug FROM shops WHERE account_id = $1`, [id])).rows[0].slug);
    const products = [9.995, 4.333, 12.5, 0.755].map((price, i) => ({ id: i + 1, name: `P${i}`, price, quantity: 500, kind: "standard", cost: 1.111 }));
    const comb = { prod: true, order: true, ship: true };
    const base = { type: 0, minOrder: 0, limit: 0, used: 0, active: true, comb };
    const coupons = [
      { ...base, id: "a", name: "A", method: "auto", dtype: "prod", kind: "percent", value: 15, picks: [1, 2] },
      { ...base, id: "b", name: "B", method: "auto", dtype: "bxgy", kind: "percent", value: 0, buyBy: "amt", buyAmt: 20, buyPicks: [3], getPicks: [2, 4], getQty: 1, getKind: "pct", getVal: 50 },
      { ...base, id: "c", name: "C", code: "TEN", dtype: "order", kind: "percent", value: 10 },
      { ...base, id: "d", name: "D", code: "THREE", dtype: "order", kind: "fixed", value: 3.333 },
    ];
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-coupons", coupons], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await pool.query(`UPDATE shops SET plan = 'pro', setup_done = 9 WHERE account_id = $1`, [id]);
    const { placeStoreOrder, setStoreOrderStatus } = await import("./storeOrders");
    const { answerReturn, askReturn, receiveReturn, refundReturn, returnsOf } = await import("./returns");
    const sum = { gross: 0, discounts: 0, back: 0 };
    let several = 0;
    for (let i = 0; i < 24; i++) {
      const lines = products.filter(() => r() < 0.75).map((p) => ({ id: p.id, qty: 1 + Math.floor(r() * 4) }));
      if (!lines.length) lines.push({ id: 1, qty: 2 });
      const placed = await placeStoreOrder(slug, { lines, coupon: pick(["TEN", "THREE", ""]), customer: { name: "Sara Test", phone: `079${1_000_000 + i}`, fulfil: "pickup", pay: "cash" }, lang: "en" });
      expect([placed.status, placed.status === 200 ? "" : placed.body]).toEqual([200, ""]);
      const o = (await pool.query(`SELECT id, number, items, subtotal, discount, total, discounts FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [id])).rows[0];
      const items = o.items as { price: number; qty: number; off?: number }[];
      const gross = items.reduce((a, l) => a + fils(l.price) * l.qty, 0);
      expect([fils(o.subtotal), fils(o.total)]).toEqual([gross, gross - fils(o.discount)]);
      if ((o.discounts ?? []).length > 1) several++;
      /* what each line was sold for: its price less its own discounts, then its share of the order's (whole fils, the
         biggest remainders first) */
      const own = items.map((l) => fils(l.price) * l.qty - fils(l.off ?? 0));
      const whole = own.reduce((a, v) => a + v, 0);
      const rest = whole - fils(o.total);
      expect(rest).toBeGreaterThanOrEqual(0);
      const off = own.map((v) => (whole ? Math.floor((rest * v) / whole) : 0));
      const order = own.map((v, k) => ({ k, m: whole ? (rest * v) % whole : 0 })).sort((a, b) => b.m - a.m || a.k - b.k);
      for (let left = rest - off.reduce((a, v) => a + v, 0), k = 0; left > 0; left--, k++) off[order[k].k] += 1;
      for (const st of ["processing", "delivered"]) expect(await setStoreOrderStatus(id, String(o.id), st)).toMatchObject({ result: "ok" });
      sum.gross += gross;
      sum.discounts += fils(o.discount);
      const back = items.map((_, k) => k).filter(() => r() < 0.5);
      if (!back.length) continue;
      const asked = await askReturn({ accountId: id, source: "store", number: Number(o.number) }, { lines: back.map((k) => ({ i: k, q: items[k].qty })), reason: "damaged" }, "merchant");
      if (asked.result !== "ok") throw new Error(asked.result);
      if ((await returnsOf(id, 1, asked.id)).list[0].status === "requested") expect((await answerReturn(id, asked.id, true)).result).toBe("ok");
      expect((await receiveReturn(id, asked.id, back.map(() => true))).result).toBe("ok");
      const want = back.reduce((a, k) => a + own[k] - off[k], 0);
      const offer = (await returnsOf(id, 1, asked.id)).list[0].offer;
      expect(fils(offer)).toBe(want);
      expect((await refundReturn(id, asked.id, { amount: offer, pay: "cash" })).result).toBe("ok");
      sum.back += want;
    }
    expect(several).toBeGreaterThan(5);
    const { storeInputs } = await import("./closedMonths");
    const { markBook } = await import("./closedMarks");
    const { pageFigures } = await import("@/components/closedMonths");
    const m = await storeInputs(id, pool as never, await markBook(id, pool as never));
    const { sum: got } = pageFigures(m.orders, m.products, { from: startOf(now) - DAY, to: startOf(now) + 2 * DAY }, null);
    expect([got.figures.gross, got.figures.discounts, got.refunds.net, got.refunds.amount, got.afterRefunds].map(fils)).toEqual([sum.gross, sum.discounts, sum.back, sum.back, sum.gross - sum.discounts - sum.back]);
  }, 90_000);
});
