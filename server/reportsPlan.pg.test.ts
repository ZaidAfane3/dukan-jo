/* The report files a plan gets (GET /api/closed-months), and the Visitors and Abandoned carts files beside sums made
   apart from the rows put in, on a real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_reports_test npx vitest run server/reportsPlan.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { PLANS_DEFAULT } from "@/components/plans";
import { addMonths, monthOf, monthSpan, type MonthKey } from "@/components/closedMonths";
import { jordanDayKey } from "@/components/jordanTime";
import { isProfitColumn, REPORT_TYPES, type FrozenFile } from "@/components/reportColumns";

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

describe.skipIf(!ok)("report files by plan, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const req = (path: string, cookie = "") => new NextRequest(`http://${HOST}${path}`, { headers: { host: HOST, origin: `http://${HOST}`, cookie } });
  const setPlans = (features: Partial<typeof PLANS_DEFAULT.features> = {}) =>
    pool.query(`INSERT INTO platform_settings (key, value) VALUES ('plans', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...PLANS_DEFAULT, features: { ...PLANS_DEFAULT.features, ...features } })]);

  /* a store on Growth made 200 days ago, with a product whose cost is 3.217 */
  async function store() {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, created_at) VALUES ('T', $1, $2, 'none', now() - interval '200 days') RETURNING id`, [`r${k}@example.test`, `+9628${k}`]);
    const id = String(rows[0].id);
    const slug = `rep-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'growth') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'growth'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    const list = [{ id: 1, name: "P1", price: 9, cost: 3.217, unlimited: true, quantity: 5, kind: "physical" }];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", list], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/"), id);
    return { id, slug, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const ask = async (cookie: string, period: unknown, rest: string) => {
    const { GET } = await import("@/app/api/closed-months/route");
    const res = await GET(req(`/api/closed-months?period=${encodeURIComponent(JSON.stringify(period))}&${rest}`, cookie));
    return { status: res.status, body: (await res.json()) as { file: FrozenFile; figures: { sum: { profit: number; figures: { cogs: number } } } } };
  };
  const monthP = (m: MonthKey) => ({ kind: "month", year: Number(m.slice(0, 4)), month: Number(m.slice(5)) });
  const now = Date.now();
  const cur = monthOf(now);
  const last = addMonths(cur, -1);

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);

  it("Growth with files but no costs and profit: no such column or number in any file, this month or a closed one", async () => {
    const s = await store();
    const { placeStoreOrder } = await import("./storeOrders");
    const placed = await placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], customer: { name: "Test Person", phone: "0791234567", fulfil: "pickup", pay: "cash" }, lang: "en" });
    expect(placed.status).toBe(200);
    try {
      await setPlans({ reportProfit: "pro" });
      for (const m of [cur, last])
        for (const lang of ["ar", "en"])
          for (let i = 0; i < REPORT_TYPES; i++) {
            const { status, body } = await ask(s.cookie, monthP(m), `part=file&section=${i}&lang=${lang}`);
            expect(status).toBe(200);
            expect(body.file.ids.filter((id) => isProfitColumn(i, id))).toEqual([]);
            expect(body.file.cells.every((r) => r.length === body.file.ids.length)).toBe(true);
            expect(JSON.stringify(body)).not.toContain("3.217");
          }
      await setPlans();
      const full = await ask(s.cookie, monthP(cur), "part=file&section=7&lang=en");
      expect(full.body.file.cells[0][full.body.file.ids.indexOf("cogs")]).toBe(3.217);
    } finally {
      await setPlans();
    }
  });

  it("the Visitors file: every day and the total are the rows put in, for a closed month and a quarter of months", async () => {
    await setPlans();
    const s = await store();
    const put = new Map<string, number[]>();
    for (const m of [cur, last, addMonths(cur, -2)]) {
      const span = monthSpan(m);
      for (let t = span.from + DAY / 2; t < Math.min(span.to, now - 2 * DAY); t += DAY) {
        const d = Math.floor(t / DAY);
        if (d % 4 === 0) continue;
        const v = [d % 7, d % 11, (d % 11) + (d % 5)];
        put.set(jordanDayKey(t), v);
        await pool.query(`INSERT INTO store_visit_days (account_id, day, visitors, visits, views) VALUES ($1, $2, $3, $4, $5)`, [s.id, jordanDayKey(t), ...v]);
      }
    }
    const sum = (ms: MonthKey[], i: number) => Array.from(put).filter(([d]) => ms.includes(d.slice(0, 7))).reduce((a, [, v]) => a + v[i], 0);
    const { body } = await ask(s.cookie, monthP(last), "part=file&section=3&lang=en");
    const at = (id: string) => body.file.ids.indexOf(id);
    for (const r of body.file.cells) expect([r[at("day")], r[at("visitors")], r[at("visits")], r[at("views")]]).toEqual([r[at("day")], ...(put.get(String(r[at("day")])) ?? [0, 0, 0])]);
    expect(["visitors", "visits", "views"].map((id) => body.file.total?.[at(id)])).toEqual([0, 1, 2].map((i) => sum([last], i)));
    const [y, m] = last.split("-").map(Number);
    const quarter = Math.ceil(m / 3);
    const months = [0, 1, 2].map((i) => `${y}-${String(quarter * 3 - i).padStart(2, "0")}`);
    const q = (await ask(s.cookie, { kind: "quarter", year: y, quarter }, "part=file&section=3&lang=en")).body.file;
    expect(q.total?.[q.ids.indexOf("visits")]).toBe(sum(months, 1));
  });

  it("this month's Abandoned carts file: every cart left this month, once each, with its total, over three pages", async () => {
    await setPlans();
    const s = await store();
    const from = monthSpan(cur).from;
    const old = now - 3 * 3_600_000;
    const want: { name: string; total: number }[] = [];
    for (let i = 0; i < 260; i++) {
      /* every 13th is from before this month, every 10th is empty, every 7th still being filled: none of them is listed */
      const before = i % 13 === 0;
      const empty = i % 10 === 0;
      const fresh = i % 7 === 0;
      /* many share a moment, so a page can end between two of the same time */
      const at = before ? from - 1000 : fresh ? now - 60_000 : Math.max(from, old - (i % 5) * 1000);
      const total = (1000 + i * 137) / 1000;
      await pool.query(`INSERT INTO store_carts (account_id, key_hash, name, items, subtotal, updated_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $6)`, [s.id, `k${i}`, `C${i}`, empty ? "[]" : JSON.stringify([{ id: 1, name: "P1", qty: 2, price: 5 }]), total, new Date(at).toISOString()]);
      if (!before && !empty && !fresh && at <= old) want.push({ name: `C${i}`, total });
    }
    const { body } = await ask(s.cookie, monthP(cur), "part=file&section=4&lang=en");
    const at = (id: string) => body.file.ids.indexOf(id);
    const got = body.file.cells.map((r) => ({ name: String(r[at("customer")]), total: Number(r[at("total")]) }));
    const sort = (l: typeof want) => [...l].sort((a, b) => a.name.localeCompare(b.name));
    expect(sort(got)).toEqual(sort(want));
    expect(got.reduce((a, c) => a + Math.round(c.total * 1000), 0)).toBe(want.reduce((a, c) => a + Math.round(c.total * 1000), 0));
    /* a closed month's file says why it has none */
    expect((await ask(s.cookie, monthP(last), "part=file&section=4&lang=en")).body.file.note).toBeTruthy();
  });
});
