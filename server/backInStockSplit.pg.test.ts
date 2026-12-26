/* "Tell them it's back" when the email service refuses a batch, on a real Postgres and a stand-in for the email service
   (nothing is ever sent). It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of
   a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_stock_test npx vitest run server/backInStockSplit.pg.test.ts */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/* the stand-in, as the real one answers: a key it took is answered again without sending twice; one bad address refuses
   the whole request. `script`: the status of the next request, by how many came before (0: no answer, "die": it takes
   the request and the server stops before noting it). */
const fake = vi.hoisted(() => ({
  got: [] as string[],
  keys: new Map<string, string>(),
  calls: [] as { key: string; to: string[] }[],
  bad: new Set<string>(),
  script: (_n: number): number | "die" | "lost" | null => null,
  turnMs: 0,
}));
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmailBatch: async (list: { to: string }[], key: string) => {
    const to = list.map((e) => e.to);
    const said = fake.script(fake.calls.length);
    fake.calls.push({ key, to });
    if (typeof said === "number") return said;
    const had = fake.keys.get(key);
    if (had !== undefined) return had === to.join() ? 200 : 409;
    if (to.some((x) => fake.bad.has(x))) return 422;
    fake.keys.set(key, to.join());
    fake.got.push(...to);
    if (said === "die") throw new Error("the server stopped");
    return said === "lost" ? 0 : 200;
  },
}));
vi.mock("./resendPace", () => ({ PACE_MS: 1200, resendTurn: async () => void (fake.turnMs && vi.setSystemTime(Date.now() + fake.turnMs)) }));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("back in stock: a refused batch, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;

  /* an open store with one product in stock, and people waiting for it, oldest first */
  async function store(people: number) {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`t${k}@shop.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro')
       ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`,
      [id, `shop-${k}`],
    );
    for (const [key, value] of [["seen-setup", { name: `shop-${k}`, slug: `shop-${k}`, pickup: true, pays: { cash: true } }], ["seen-products", [{ id: 1, name: "P1", price: 5, unlimited: true, quantity: 500, kind: "physical" }]]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const to = Array.from({ length: people }, (_, i) => `p${i}x${k}@people.test`);
    for (const [i, e] of to.entries())
      await pool.query(`INSERT INTO store_signups (account_id, kind, email, email_hash, lang, source, product_id, size, product_name) VALUES ($1, 'back_in_stock', $2, $3, 'en', 'product', 1, '', 'P1')`, [id, e, `h${k}-${i}`]);
    return { id, to };
  }
  const press = async (id: string) => (await import("./storeSignups")).notifyBackInStock(id, { product: 1 });
  const sweep = async () => (await import("./storeSignups")).sweepBackInStock();
  const stale = (id: string) => pool.query(`UPDATE store_signups SET claimed_at = now() - interval '5 minutes' WHERE account_id = $1 AND claim_key IS NOT NULL`, [id]);
  const counts = async (id: string) =>
    (
      await pool.query(
        `SELECT count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NULL)::int AS waiting, count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NOT NULL)::int AS sending,
                count(*) FILTER (WHERE notified_at IS NOT NULL)::int AS closed, count(*) FILTER (WHERE notified_at IS NOT NULL AND email <> '')::int AS kept FROM store_signups WHERE account_id = $1`,
        [id],
      )
    ).rows[0];
  const once = () => expect(new Set(fake.got).size).toBe(fake.got.length);
  const usedToday = async (id: string) => {
    const { reserveTry } = await import("./auth");
    const backs: (() => void)[] = [];
    for (let b = reserveTry(`stock-mail-shop:${id}`, 1000, 24 * 60); b; b = reserveTry(`stock-mail-shop:${id}`, 1000, 24 * 60)) backs.push(b);
    backs.forEach((b) => b());
    return 1000 - backs.length;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    await import("./storeSignups");
  }, 60_000);
  beforeEach(async () => {
    vi.useRealTimers();
    await pool.query(`DELETE FROM store_signups`);
    Object.assign(fake, { got: [], calls: [], turnMs: 0, script: () => null });
    fake.keys.clear();
    fake.bad.clear();
  });
  afterAll(() => vi.useRealTimers());

  it("one bad address among several: the others are told, it is closed, not counted as told, and only its allowance comes back", async () => {
    const s = await store(5);
    fake.bad.add(s.to[1]);
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: 4, left: 0 } });
    expect([...fake.got].sort()).toEqual(s.to.filter((_, i) => i !== 1));
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 4, kept: 0 });
    expect(await usedToday(s.id)).toBe(4);
  });

  it("refused alone: it waits, and is closed once another waiting is accepted beside it", async () => {
    const s = await store(2);
    fake.bad.add(s.to[0]);
    await pool.query(`UPDATE store_signups SET size = 'later' WHERE account_id = $1 AND email = $2`, [s.id, s.to[1]]);
    for (let i = 0; i < 2; i++) expect(await press(s.id)).toEqual({ status: 503, body: { result: "failed" } });
    expect(await usedToday(s.id)).toBe(0);
    await pool.query(`UPDATE store_signups SET size = '' WHERE account_id = $1`, [s.id]);
    expect(await counts(s.id)).toMatchObject({ waiting: 2 });
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: 1, left: 0 } });
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 1, kept: 0 });
  });

  it.each([3, 40])("all %i refused (our own mistake): it stops early and nobody is erased", async (many) => {
    const s = await store(many);
    fake.script = () => 422;
    expect(await press(s.id)).toEqual({ status: 503, body: { result: "failed" } });
    expect(fake.calls.length).toBe(1 + Math.min(many, 5));
    expect(await counts(s.id)).toEqual({ waiting: many, sending: 0, closed: 0, kept: 0 });
    expect(await usedToday(s.id)).toBe(0);
    fake.script = () => null;
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: many, left: 0 } });
    once();
  });

  it("many bad at the front: they are passed, and closed", async () => {
    const s = await store(14);
    s.to.slice(0, 12).forEach((e) => fake.bad.add(e));
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: 2, left: 0 } });
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 2, kept: 0 });
  });

  it("many bad at both ends: the next presses try those refused last and reach the good ones", async () => {
    const s = await store(15);
    s.to.forEach((e, i) => i !== 7 && fake.bad.add(e));
    const said: number[] = [];
    for (let i = 0; i < 3; i++) said.push((await press(s.id)).status);
    expect(said).toEqual([503, 503, 200]);
    expect(fake.got).toEqual([s.to[7]]);
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 1, kept: 0 });
  });

  it("a hundred bad ones ahead never hold up the one after them for ever", async () => {
    const s = await store(101);
    s.to.slice(0, 100).forEach((e) => fake.bad.add(e));
    let presses = 0;
    while (!fake.got.length && presses < 30) presses += (await press(s.id), 1);
    expect(presses).toBeLessThanOrEqual(2);
  });

  it("the server stops with only refusals so far: the sweep erases nobody without proof", async () => {
    const s = await store(4);
    s.to.forEach((e) => fake.bad.add(e));
    fake.script = (i) => {
      if (i === 2) throw new Error("the server stopped");
      return null;
    };
    await expect(press(s.id)).rejects.toThrow("stopped");
    expect(await counts(s.id)).toMatchObject({ sending: 4 });
    await stale(s.id);
    fake.script = () => null;
    expect(await sweep()).toBe(false);
    expect(await counts(s.id)).toEqual({ waiting: 4, sending: 0, closed: 0, kept: 0 });
    expect(await usedToday(s.id)).toBe(0);
  });

  it("the server stops midway: the sweep finishes, nobody is mailed twice", async () => {
    const s = await store(5);
    fake.bad.add(s.to[2]);
    fake.script = (i) => (i === 2 ? "die" : null);
    await expect(press(s.id)).rejects.toThrow("stopped");
    expect(fake.got).toEqual([s.to[0], s.to[4]]);
    expect(await counts(s.id)).toMatchObject({ waiting: 0, sending: 4, closed: 1 });
    /* a restart forgets what is kept in memory */
    (globalThis as { bastahStockAnswers?: { proven: Set<string>; refused: Set<string> } }).bastahStockAnswers?.proven.clear();
    await stale(s.id);
    expect(await sweep()).toBe(false);
    expect([...fake.got].sort()).toEqual(s.to.filter((_, i) => i !== 2));
    once();
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 4, kept: 0 });
  });

  it("no answer midway: that one stays under its key and the answer is \"sending\"", async () => {
    const s = await store(4);
    fake.bad.add(s.to[2]);
    fake.script = (i) => (i === 2 ? "lost" : null);
    expect(await press(s.id)).toEqual({ status: 202, body: { result: "sending", sent: 1, left: 0 } });
    await stale(s.id);
    await sweep();
    expect([...fake.got].sort()).toEqual(s.to.filter((_, i) => i !== 2));
    once();
  });

  it.each([429, 401, 403])("%i midway: the sent are told, the rest wait again with their allowances", async (code) => {
    const s = await store(5);
    fake.bad.add(s.to[2]);
    fake.script = (i) => (i === 3 ? code : null);
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: 2, left: 3 } });
    expect(await counts(s.id)).toEqual({ waiting: 3, sending: 0, closed: 2, kept: 0 });
    expect(await usedToday(s.id)).toBe(2);
    fake.script = () => null;
    expect(await press(s.id)).toEqual({ status: 200, body: { result: "ok", sent: 2, left: 0 } });
    once();
  });

  it("our own key refused (401): nobody is closed", async () => {
    const s = await store(3);
    fake.script = () => 401;
    expect(await press(s.id)).toEqual({ status: 503, body: { result: "failed" } });
    expect(await counts(s.id)).toEqual({ waiting: 3, sending: 0, closed: 0, kept: 0 });
  });

  it("a hundred: the press stops after a few seconds and the sweep sends the rest once", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    fake.turnMs = 1200;
    const s = await store(100);
    fake.bad.add(s.to[0]);
    const from = Date.now();
    const r = await press(s.id);
    expect(Date.now() - from).toBeLessThan(12_000);
    expect(r).toMatchObject({ status: 202, body: { result: "sending", left: 0 } });
    expect((r.body as { sent: number }).sent).toBe(fake.got.length);
    for (let i = 0; i < 3; i++) {
      await stale(s.id);
      await sweep();
    }
    expect([...fake.got].sort()).toEqual(s.to.slice(1).sort());
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 99, kept: 0 });
    expect(await usedToday(s.id)).toBe(99);
  }, 60_000);

  it("the sweep splits a refused batch too, after a try that may have gone out", async () => {
    const s = await store(4);
    fake.bad.add(s.to[2]);
    fake.script = (i) => (i < 2 ? 0 : null);
    expect((await press(s.id)).status).toBe(202);
    expect(await counts(s.id)).toMatchObject({ sending: 4 });
    await stale(s.id);
    expect(await sweep()).toBe(false);
    expect([...fake.got].sort()).toEqual(s.to.filter((_, i) => i !== 2));
    expect(await counts(s.id)).toEqual({ waiting: 0, sending: 0, closed: 3, kept: 0 });
    expect(await usedToday(s.id)).toBe(3);
  });

  it.each([429, 401])("the sweep, %i: one that may have gone out keeps its key, the untried wait again", async (code) => {
    const s = await store(4);
    fake.bad.add(s.to[3]);
    fake.script = (i) => (i === 1 ? "die" : null);
    await expect(press(s.id)).rejects.toThrow("stopped");
    await stale(s.id);
    fake.script = () => code;
    await sweep();
    expect(await counts(s.id)).toEqual({ waiting: 3, sending: 1, closed: 0, kept: 0 });
    fake.script = () => null;
    await stale(s.id);
    await sweep();
    await press(s.id);
    expect([...fake.got].sort()).toEqual(s.to.slice(0, 3).sort());
    once();
  });
});
