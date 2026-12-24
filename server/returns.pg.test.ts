/* Return requests on a real Postgres: who may ask, and that the money and the stock move once. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_returns_test npx vitest run server/returns.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { refundsIn, type CountedOrder } from "@/components/storeNumbers";
import { RETURNS_DEFAULT, type ReturnsSetting } from "@/components/returnRules";

type Mail = { to: string; subject: string; text?: string; code?: string; foot?: { link?: { url: string } } };
const mails = vi.hoisted(() => [] as unknown[]) as Mail[];
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => true,
  sendEmail: async (e: Mail) => void mails.push(e),
  sendEmailSoon: (e: Mail) => void mails.push(e),
  sendEmailBatch: async () => 200,
}));

/* the emails of the orders delivered here go in line, one after the other: no wait between them */
vi.mock("./resendPace", () => ({ PACE_MS: 0, resendTurn: async () => {} }));

/* the code check reads the visitor from the request's own headers (next/headers): the last request made here */
const now = vi.hoisted(() => ({ ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "x-forwarded-for": now.ip }) }));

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

describe.skipIf(!ok)("returns on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let ipN = 0;
  const setReturns = async (s: Partial<ReturnsSetting> = {}) =>
    void (await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('order_returns', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ ...RETURNS_DEFAULT, ...s })]));
  const req = (path: string, method = "GET", body?: unknown, cookie = "", ip = "") => {
    now.ip = ip || `10.2.${Math.floor(++ipN / 250)}.${ipN % 250}`;
    return new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": now.ip },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const cookieOf = (res: NextResponse) => res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");

  type Shop = { id: string; slug: string; cookie: string };
  async function store(): Promise<Shop> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`r${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `ret-${k}`;
    await pool.query(
      `INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`,
      [id, slug],
    );
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    const products = [
      { id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard", cost: 4 },
      { id: 2, name: "Musk", price: 5, quantity: 20, kind: "standard", cost: 2 },
      { id: 3, name: "Guide", price: 3, unlimited: true, quantity: 0, kind: "digital" },
    ];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("/"), id);
    return { id, slug, cookie: cookieOf(res) };
  }
  let who = 0;
  type Placed = { id: string; number: number; phone: string; email: string };
  async function order(s: Shop, lines: { id: number; qty: number }[] = [{ id: 1, qty: 3 }, { id: 2, qty: 1 }], delivered = true): Promise<Placed> {
    const { placeStoreOrder, setStoreOrderStatus } = await import("./storeOrders");
    const phone = `079${1_000_000 + ((n + ++who * 7919) % 8_999_999)}`;
    const email = `c${++n}@example.test`;
    const r = await placeStoreOrder(s.slug, { lines, customer: { name: "Sara Test", phone, email, fulfil: "pickup", pay: "cash" }, lang: "en" });
    expect(r.status).toBe(200);
    const { rows } = await pool.query(`SELECT id, number FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [s.id]);
    const o = { id: String(rows[0].id), number: Number(rows[0].number), phone, email };
    if (delivered) for (const st of ["processing", "delivered"]) expect(await setStoreOrderStatus(s.id, o.id, st)).toMatchObject({ result: "ok" });
    return o;
  }
  const stock = async (s: Shop) => (JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [s.id])).rows[0].value) as { quantity: number }[]).slice(0, 2).map((p) => p.quantity);
  const refunds = async (s: Shop) => (await pool.query(`SELECT amount, lines, undone_at FROM order_refunds WHERE account_id = $1 ORDER BY id`, [s.id])).rows.map((r) => ({ amount: Number(r.amount), part: !!r.lines, undone: !!r.undone_at }));
  const statusOf = async (o: Placed) => (await pool.query(`SELECT status FROM store_orders WHERE id = $1`, [o.id])).rows[0].status;
  const pub = async (what: "" | "code" | "verify" | "open", slug: string, body: unknown, o: { cookie?: string; ip?: string } = {}) => {
    const m = what === "code" ? await import("@/app/api/public/store/[slug]/return/code/route") : what === "verify" ? await import("@/app/api/public/store/[slug]/return/verify/route") : what === "open" ? await import("@/app/api/public/store/[slug]/return/open/route") : await import("@/app/api/public/store/[slug]/return/route");
    const res = await m.POST(req(`/api/public/store/${slug}/return/${what}`, "POST", body, o.cookie, o.ip), { params: Promise.resolve({ slug }) });
    return { status: res.status, body: await res.json() };
  };
  const step = async (s: Shop, id: string, body: unknown) => {
    const { POST } = await import("@/app/api/returns/[id]/route");
    const res = await POST(req(`/api/returns/${id}`, "POST", body, s.cookie), { params: Promise.resolve({ id }) });
    return { status: res.status, body: await res.json() };
  };
  const list = async (s: Shop) => {
    const { GET } = await import("@/app/api/returns/route");
    return (await GET(req("/api/returns", "GET", undefined, s.cookie))).json();
  };
  const ask = async (s: Shop, o: Placed, lines: { i: number; q: number }[], by: "customer" | "merchant" = "customer") => (await import("./returns")).askReturn({ accountId: s.id, source: "store", number: o.number }, { lines, reason: "damaged" }, by);
  /* the whole way of a request, to the money given back */
  const through = async (s: Shop, o: Placed, lines: { i: number; q: number }[], put = lines.map(() => true), amount?: number) => {
    const a = await ask(s, o, lines);
    if (a.result !== "ok") throw new Error(a.result);
    expect((await step(s, a.id, { step: "accept" })).status).toBe(200);
    expect((await step(s, a.id, { step: "receive", stock: put })).status).toBe(200);
    const offer = (await list(s)).list[0].offer as number;
    const r = await step(s, a.id, { step: "refund", amount: amount ?? offer, pay: "cash" });
    expect(r.status).toBe(200);
    return { id: a.id, offer, ...r.body };
  };
  const shopperCookie = async (phone: string) => {
    const m = await import("./shoppers");
    const { savedMobile } = await import("@/components/phone");
    const p = savedMobile(phone);
    await m.shopperByPhone(p);
    const { rows } = await pool.query(`INSERT INTO shopper_accounts (phone, phone_hash) VALUES ($1, $2) ON CONFLICT (phone_hash) DO UPDATE SET phone = EXCLUDED.phone RETURNING id`, [p, m.shopperKey(p)]);
    const res = NextResponse.json({});
    await m.startShopperSession(res, req("/"), String(rows[0].id));
    return cookieOf(res);
  };
  /* every code asked for an order so far is sent or refused: they go one after the other after the answer (the code route's
     own queue), so this waits for the last one however slow the computer is, never a fixed time */
  const codesDone = async (orderId: string) => (await import("./emailVerify")).oneAtATime(`return-code:${orderId}`, async () => {});
  const waitMail = async (to: string, has: (m: Mail) => boolean) => {
    for (let k = 0; k < 60; k++) {
      const m = mails.find((x) => x.to === to && has(x));
      if (m) return m;
      await new Promise((r) => setTimeout(r, 50));
    }
    return null;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);
  beforeEach(() => setReturns());
  afterAll(() => setReturns());

  /* ---------- who may ask ---------- */

  it("a signed-in shopper opens his own order only, at its own store only", async () => {
    const [s, other] = [await store(), await store()];
    const [mine, theirs] = [await order(s), await order(s)];
    const cookie = await shopperCookie(mine.phone);
    expect(await pub("open", s.slug, { number: mine.number }, { cookie })).toMatchObject({ status: 200, body: { order: { number: mine.number, state: "ok" } } });
    for (const [slug, number, c] of [[s.slug, theirs.number, cookie], [other.slug, mine.number, cookie], [s.slug, mine.number, ""], [s.slug, 99_999, cookie]] as const) expect(await pub("open", slug, { number }, { cookie: c })).toEqual({ status: 404, body: { result: "none" } });
    expect((await pub("", s.slug, { number: theirs.number, lines: [{ i: 0, q: 1 }], reason: "damaged" }, { cookie })).status).toBe(404);
  });

  it("the delivered email carries a private link that opens that order only; a wrong or ended one opens nothing", async () => {
    const [s, other] = [await store(), await store()];
    const o = await order(s);
    const m = await waitMail(o.email, (x) => !!x.foot?.link);
    const token = m?.foot?.link?.url.split("#r=")[1] ?? "";
    expect(token).toHaveLength(43);
    expect((await pool.query(`SELECT 1 FROM order_return_links WHERE token_hash = $1`, [token])).rows).toHaveLength(0);
    expect(await pub("open", s.slug, { token })).toMatchObject({ status: 200, body: { order: { number: o.number } } });
    expect((await pub("open", other.slug, { token })).status).toBe(404);
    expect((await pub("open", s.slug, { token: `${token.slice(0, 42)}${token[42] === "A" ? "B" : "A"}` })).status).toBe(404);
    await pool.query(`UPDATE order_return_links SET expires_at = now() - interval '1 second' WHERE store_order_id = $1`, [o.id]);
    expect((await pub("open", s.slug, { token })).status).toBe(404);
    expect((await pub("", s.slug, { token, lines: [{ i: 0, q: 1 }], reason: "damaged" })).status).toBe(404);
  });

  it("the code goes to the saved email only, and the answer never says whether the order exists", async () => {
    const s = await store();
    const o = await order(s);
    const ip = "10.9.0.1";
    const real = await pub("code", s.slug, { number: o.number, lang: "en", email: "stranger@example.test" }, { ip });
    const none = await pub("code", s.slug, { number: 77_777, lang: "en" }, { ip });
    expect(real).toEqual(none);
    const m = await waitMail(o.email, (x) => !!x.code);
    expect(m?.code).toMatch(/^\d{6}$/);
    expect(mails.some((x) => x.to === "stranger@example.test")).toBe(false);
    const wrong = m?.code === "000000" ? "000001" : "000000";
    expect(await pub("verify", s.slug, { number: o.number, code: wrong }, { ip })).toEqual({ status: 401, body: { result: "wrong" } });
    expect(await pub("verify", s.slug, { number: 77_777, code: wrong }, { ip })).toEqual({ status: 401, body: { result: "wrong" } });
    const good = await pub("verify", s.slug, { number: o.number, code: m?.code }, { ip });
    expect(good).toMatchObject({ status: 200, body: { result: "ok", order: { number: o.number } } });
    expect((await pub("open", s.slug, { token: good.body.token })).status).toBe(200);
  });

  it("codes: the tries run out, and a stranger's wrong tries never lock the customer out", async () => {
    const s = await store();
    const o = await order(s);
    await pub("code", s.slug, { number: o.number, lang: "en" }, { ip: "10.9.1.1" });
    const code = (await waitMail(o.email, (x) => !!x.code))?.code as string;
    const bad = code === "111111" ? "111112" : "111111";
    const seen = new Set<number>();
    for (let k = 0; k < 9; k++) seen.add((await pub("verify", s.slug, { number: o.number, code: bad }, { ip: "10.9.1.2" })).status);
    expect(Array.from(seen).sort()).toEqual([401, 429]);
    expect((await pub("verify", s.slug, { number: o.number, code }, { ip: "10.9.1.2" })).status).toBe(429);
    expect((await pub("verify", s.slug, { number: o.number, code }, { ip: "10.9.1.1" })).status).toBe(200);
  });

  it("ten 6-digit codes a day for one order, whoever asks, then a long one an hour that anyone reading the mailbox can use", async () => {
    const s = await store();
    const o = await order(s);
    for (let k = 0; k < 15; k++) expect((await pub("code", s.slug, { number: o.number, lang: "en" }, { ip: `10.8.0.${k + 1}` })).body.result).toBe("sent");
    await codesDone(o.id);
    const got = mails.filter((x) => x.to === o.email && x.code);
    expect(got.length).toBe(11);
    const long = got.find((x) => x.code!.length > 6)!.code!;
    for (let k = 0; k < 20; k++) await pub("verify", s.slug, { number: o.number, code: "ABCDE-FGHJK" }, { ip: `10.8.1.${k + 1}` });
    expect((await pub("verify", s.slug, { number: o.number, code: long.toLowerCase() }, { ip: "10.8.2.1" })).status).toBe(200);
    /* never for another order */
    const o2 = await order(s);
    expect((await pub("verify", s.slug, { number: o2.number, code: long }, { ip: "10.8.2.2" })).status).toBe(401);
  });

  it("codes count only when really sent, and one visitor never uses them all up", async () => {
    const s = await store();
    const o = await order(s);
    const sentTo = () => mails.filter((x) => x.to === o.email && x.code).length;
    /* the same visitor pressing again within the minute: one email, one counted */
    for (let k = 0; k < 8; k++) expect((await pub("code", s.slug, { number: o.number, lang: "en" }, { ip: "10.7.0.1" })).body).toEqual({ result: "sent", again: 60 });
    await codesDone(o.id);
    expect(sentTo()).toBe(1);
    for (let k = 0; k < 12; k++) await pub("code", s.slug, { number: o.number, lang: "en" }, { ip: `10.7.1.${k + 1}` });
    await codesDone(o.id);
    /* ten, and one long */
    expect(sentTo()).toBe(11);
    /* four a day for one visitor, however long he waits between them */
    const { limitReached } = await import("./auth");
    const o2 = await order(s);
    for (let k = 0; k < 3; k++) {
      await pub("code", s.slug, { number: o2.number, lang: "en" }, { ip: "10.7.2.1" });
      await codesDone(o2.id);
      await pool.query(`UPDATE email_codes SET created_at = now() - interval '2 minutes' WHERE ref = $1`, [`rt:${o2.id}`]);
    }
    expect(limitReached(`return-code-each:${o2.id}|10.7.2.1`, 3, 24 * 60)).toBe(true);
    expect(limitReached(`return-code-each:${o2.id}|10.7.2.1`, 4, 24 * 60)).toBe(false);
  }, 20_000);

  it("a store that stopped taking requests still sends a code for an order that has one, and for no other", async () => {
    const s = await store();
    const [open, refused, none] = [await order(s), await order(s), await order(s)];
    expect((await ask(s, open, [{ i: 0, q: 1 }])).result).toBe("ok");
    const no = (await ask(s, refused, [{ i: 0, q: 1 }])) as { id: string };
    expect((await step(s, no.id, { step: "refuse", reason: "It was used" })).status).toBe(200);
    const { saveStoreReturns } = await import("./returns");
    await saveStoreReturns(s.id, { ask: false, days: 7, except: [], digital: false });
    const codeOf = async (o: Placed, ip: string) => {
      const said = await pub("code", s.slug, { number: o.number, lang: "en" }, { ip });
      expect(said).toEqual({ status: 200, body: { result: "sent", again: 60 } });
      await codesDone(o.id);
      return mails.find((x) => x.to === o.email && x.code)?.code;
    };
    const see = async (o: Placed, ip: string) => (await pub("verify", s.slug, { number: o.number, code: await codeOf(o, ip) }, { ip })).body.order;
    expect(await see(open, "10.6.0.1")).toMatchObject({ state: "open", returns: [{ status: "requested" }] });
    expect(await see(refused, "10.6.0.2")).toMatchObject({ state: "off", returns: [{ status: "refused", refuse: "It was used" }] });
    expect(await codeOf(none, "10.6.0.3")).toBeUndefined();
    /* returns off altogether: none, as before */
    await setReturns({ on: false });
    mails.length = 0;
    expect(await codeOf(open, "10.6.0.4")).toBeUndefined();
  });

  it("two stores never see or change each other's requests, photos included", async () => {
    const [s, other] = [await store(), await store()];
    const o = await order(s);
    const cookie = await shopperCookie(o.phone);
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#ae72ff" } }).png().toBuffer();
    const r = await pub("", s.slug, { number: o.number, lines: [{ i: 0, q: 1 }], reason: "wrong", note: "Not mine", photos: [`data:image/png;base64,${png.toString("base64")}`] }, { cookie });
    expect(r).toMatchObject({ status: 200, body: { order: { state: "open" } } });
    const mine = (await list(s)).list[0];
    expect(mine).toMatchObject({ number: o.number, note: "Not mine", reason: "wrong", status: "requested", offer: 10 });
    expect(mine.photos).toHaveLength(1);
    expect((await list(other)).list).toEqual([]);
    expect((await step(other, mine.id, { step: "accept" })).status).toBe(404);
    const photo = await import("@/app/api/returns/photos/[id]/route");
    const get = async (x: Shop) => (await photo.GET(req("/api/returns/photos/x", "GET", undefined, x.cookie), { params: Promise.resolve({ id: mine.photos[0] }) })).status;
    expect([await get(s), await get(other)]).toEqual([200, 404]);
    const raw = (await pool.query(`SELECT data FROM order_return_photos WHERE id = $1`, [mine.photos[0]])).rows[0].data as Buffer;
    expect(raw.includes(Buffer.from("PNG"))).toBe(false);
    expect((await pool.query(`SELECT kind FROM notifications WHERE account_id = $1 AND kind = 'returnRequested'`, [s.id])).rows).toHaveLength(1);
    expect((await pub("", s.slug, { number: o.number, lines: [{ i: 0, q: 1 }], reason: "wrong", photos: ["data:image/png;base64,AAAA"] }, { cookie })).status).toBe(400);
  });

  it("a deleted customer account: the order and its return request stay with the store as they were, no longer his account's", async () => {
    const s = await store();
    const o = await order(s);
    const cookie = await shopperCookie(o.phone);
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#ae72ff" } }).png().toBuffer();
    expect((await pub("", s.slug, { number: o.number, lines: [{ i: 0, q: 1 }], reason: "wrong", note: "Keep me", photos: [`data:image/png;base64,${png.toString("base64")}`] }, { cookie })).status).toBe(200);
    const kept = async () => (await pool.query(`SELECT to_jsonb(o) - 'shopper_hash' AS o, (SELECT jsonb_agg(r) FROM order_returns r WHERE r.store_order_id = o.id) AS r FROM store_orders o WHERE o.id = $1`, [o.id])).rows[0];
    const before = await kept();
    const { rows } = await pool.query(`SELECT a.id, o.shopper_hash AS hash FROM store_orders o JOIN shopper_accounts a ON a.phone_hash = o.shopper_hash WHERE o.id = $1`, [o.id]);
    const { deleteShopper } = await import("./shoppers");
    await deleteShopper({ id: String(rows[0].id), hash: rows[0].hash });
    expect(await kept()).toEqual(before);
    expect((await pool.query(`SELECT shopper_hash FROM store_orders WHERE id = $1`, [o.id])).rows[0].shopper_hash).toBe("");
    const mine = (await list(s)).list[0];
    expect(mine).toMatchObject({ number: o.number, note: "Keep me" });
    expect(mine.photos).toHaveLength(1);
  });

  /* ---------- the store's rules ---------- */

  it("only a delivered order, within the days, with what can be returned; the merchant himself may after them", async () => {
    const s = await store();
    const waiting = await order(s, [{ id: 1, qty: 1 }], false);
    expect(await ask(s, waiting, [{ i: 0, q: 1 }])).toEqual({ result: "not-delivered" });
    const o = await order(s, [{ id: 1, qty: 2 }, { id: 3, qty: 1 }]);
    expect(await ask(s, o, [{ i: 1, q: 1 }])).toEqual({ result: "not-returnable" });
    expect(await ask(s, o, [{ i: 0, q: 3 }])).toEqual({ result: "not-returnable" });
    const { saveStoreReturns } = await import("./returns");
    expect(await saveStoreReturns(s.id, { ask: true, days: 3, except: [1], digital: true })).toBe("ok");
    expect(await ask(s, o, [{ i: 0, q: 1 }])).toEqual({ result: "not-returnable" });
    expect((await ask(s, o, [{ i: 1, q: 1 }])).result).toBe("ok");
    await saveStoreReturns(s.id, { ask: true, days: 3, except: [], digital: false });
    const late = await order(s);
    await pool.query(`UPDATE store_orders SET delivered_at = now() - interval '5 days', first_delivered_at = now() - interval '5 days' WHERE id = $1`, [late.id]);
    expect(await ask(s, late, [{ i: 0, q: 1 }])).toEqual({ result: "late" });
    expect((await ask(s, late, [{ i: 0, q: 1 }], "merchant")).result).toBe("ok");
    await saveStoreReturns(s.id, { ask: false, days: 3, except: [], digital: false });
    expect(await ask(s, await order(s), [{ i: 0, q: 1 }])).toEqual({ result: "off" });
  });

  it("his orders page says of each order what its return page would: what can be asked, or the return it has and the money", async () => {
    const { saveStoreReturns } = await import("./returns");
    const { GET } = await import("@/app/api/shopper/orders/route");
    const [s, off] = [await store(), await store()];
    const mine = { waiting: await order(s, [{ id: 1, qty: 1 }], false), ok: await order(s), late: await order(s), codes: await order(s, [{ id: 3, qty: 1 }]), refused: await order(s), going: await order(s), part: await order(s), whole: await order(s, [{ id: 1, qty: 1 }]), again: await order(s), off: await order(off) };
    await saveStoreReturns(off.id, { ask: false, days: 7, except: [], digital: false });
    await pool.query(`UPDATE store_orders SET delivered_at = now() - interval '40 days', first_delivered_at = now() - interval '40 days' WHERE id = $1`, [mine.late.id]);
    const refused = (await ask(s, mine.refused, [{ i: 0, q: 1 }])) as { id: string };
    await step(s, refused.id, { step: "refuse", reason: "It was used" });
    const going = (await ask(s, mine.going, [{ i: 0, q: 1 }])) as { id: string };
    await step(s, going.id, { step: "accept" });
    await through(s, mine.part, [{ i: 0, q: 2 }], [true], 18.5);
    await through(s, mine.whole, [{ i: 0, q: 1 }]);
    /* one closed by a status slip doesn't count: he may ask again */
    await ask(s, mine.again, [{ i: 0, q: 1 }]);
    const { setStoreOrderStatus } = await import("./storeOrders");
    for (const st of ["shipping", "delivered"]) await setStoreOrderStatus(s.id, mine.again.id, st);
    /* all of them one shopper's */
    const cookie = await shopperCookie(mine.ok.phone);
    await pool.query(`UPDATE store_orders SET shopper_hash = (SELECT shopper_hash FROM store_orders WHERE id = $1) WHERE id = ANY($2)`, [mine.ok.id, Object.values(mine).map((o) => o.id)]);
    const seen = async () => {
      const { orders } = (await (await GET(req("/api/shopper/orders", "GET", undefined, cookie))).json()) as { orders: { key: string; returns?: unknown }[] };
      expect(orders).toHaveLength(10);
      return Object.fromEntries(Object.entries(mine).map(([k, o]) => [k, orders.find((x) => x.key === `${k === "off" ? off.slug : s.slug}-${o.number}`)?.returns]));
    };
    const got = await seen();
    expect(got).toEqual({ waiting: undefined, ok: "ask", late: undefined, codes: undefined, refused: { status: "refused" }, going: { status: "accepted" }, part: { status: "refunded", amount: 18.5 }, whole: { status: "refunded", amount: 10 }, again: "ask", off: undefined });
    /* the very answer of the return page itself */
    for (const [k, o] of Object.entries(mine)) {
      const page = (await pub("open", k === "off" ? off.slug : s.slug, { number: o.number }, { cookie })).body.order;
      expect(page.state === "ok", k).toBe(got[k] === "ask");
      expect(page.returns.find((r: { status: string }) => r.status !== "closed")?.status, k).toBe((got[k] as { status?: string } | undefined)?.status);
    }
    await setReturns({ on: false });
    expect(Object.values(await seen())).toEqual(Array(10).fill(undefined));
  }, 60_000);

  it("Diwan's switch off refuses every request and step", async () => {
    const s = await store();
    const o = await order(s);
    const a = await ask(s, o, [{ i: 0, q: 1 }]);
    await setReturns({ on: false });
    expect(await ask(s, await order(s), [{ i: 0, q: 1 }])).toEqual({ result: "off" });
    expect(await ask(s, await order(s), [{ i: 0, q: 1 }], "merchant")).toEqual({ result: "off" });
    if (a.result === "ok") expect((await step(s, a.id, { step: "accept" })).status).toBe(403);
    expect(await list(s)).toMatchObject({ settings: { on: false }, list: [] });
  });

  it("switched off after the products came back: that return can still be finished, nothing else", async () => {
    const s = await store();
    const [o, o2] = [await order(s), await order(s)];
    const a = (await ask(s, o, [{ i: 0, q: 1 }], "merchant")) as { id: string };
    const b = (await ask(s, o2, [{ i: 0, q: 1 }], "merchant")) as { id: string };
    await step(s, a.id, { step: "receive", stock: [true] });
    await setReturns({ on: false });
    expect((await list(s)).list.map((x: { id: string }) => x.id)).toEqual([a.id]);
    expect((await step(s, b.id, { step: "receive", stock: [true] })).status).toBe(403);
    expect((await step(s, a.id, { step: "refund", amount: 10, pay: "cash" })).status).toBe(200);
  });

  it("Diwan can't undo a delivery while its products are back, and the merchant can always bring it back to delivered", async () => {
    const s = await store();
    const o = await order(s);
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'T', 'owner', 'none') RETURNING id`, [`s${++n}@example.test`]);
    const me = { id: String(rows[0].id) } as import("./staff").Staff;
    await pool.query(`UPDATE store_orders SET ship_by = 'dukkan', ship_state = 'delivered' WHERE id = $1`, [o.id]);
    const { markShipOrder } = await import("./shipOrders");
    const mark = (body: Record<string, unknown>) => markShipOrder(req("/", "PATCH"), me, o.id, body);
    const a = (await ask(s, o, [{ i: 0, q: 1 }], "merchant")) as { id: string };
    await step(s, a.id, { step: "receive", stock: [true] });
    expect(await mark({ state: "waiting" })).toBe("return-open");
    expect(await mark({ state: "failed", note: "Not home" })).toBe("return-open");
    expect(await statusOf(o)).toBe("delivered");
    await pool.query(`UPDATE store_orders SET status = 'shipping' WHERE id = $1`, [o.id]);
    const { setStoreOrderStatus } = await import("./storeOrders");
    expect((await setStoreOrderStatus(s.id, o.id, "cancelled")).result).toBe("return-open");
    expect((await setStoreOrderStatus(s.id, o.id, "delivered")).result).toBe("ok");
    expect((await step(s, a.id, { step: "refund", amount: 10, pay: "cash" })).status).toBe(200);
    expect(await mark({ state: "waiting" })).toBe("ok");
  });

  it("more given back than the returned pieces and the delivery fee: it comes off the pieces left, everywhere", async () => {
    const s = await store();
    const o = await order(s);
    const total = Number((await pool.query(`SELECT total FROM store_orders WHERE id = $1`, [o.id])).rows[0].total);
    await through(s, o, [{ i: 0, q: 1 }], [true], total);
    const { serverRows } = await import("@/components/storeOrderRows");
    const { summaryFigures } = await import("@/components/sectionNumbers");
    const { allStoreOrders } = await import("./storeOrders");
    const f = summaryFigures(serverRows(JSON.parse(JSON.stringify((await allStoreOrders(s.id)).orders))), [], { from: 1, to: Date.now() + 86_400_000 });
    expect([f.refunds.amount, f.afterRefunds]).toEqual([total, 0]);
    expect(await statusOf(o)).toBe("delivered");
  });

  it("the wallet and Diwan's sales show what was really given back", async () => {
    const s = await store();
    const [o, o2] = [await order(s), await order(s)];
    await through(s, o, [{ i: 0, q: 1 }], [true], 7);
    const { STORE_ORDERS_SQL } = await import("./orderSql");
    const { syncShop } = await import("./shops");
    const sales = async () => Number((await pool.query(`SELECT so.sales FROM shops s LEFT JOIN LATERAL ${STORE_ORDERS_SQL("s")} so ON true WHERE s.account_id = $1`, [s.id])).rows[0].sales);
    expect(await sales()).toBe(63);
    await through(s, o2, [{ i: 0, q: 3 }, { i: 1, q: 1 }], [true, true], 30);
    expect(await statusOf(o2)).toBe("refunded");
    /* every piece of the second came back for 30 of its 35: he keeps the 5, and Diwan says so */
    expect(await sales()).toBe(33);
    const { rows } = await pool.query(`SELECT order_no, lines IS NOT NULL AS part, amount FROM order_refunds WHERE account_id = $1 ORDER BY id`, [s.id]);
    expect(rows.map((r) => [r.order_no, r.part, Number(r.amount)])).toEqual([[o.number, true, 7], [o2.number, true, 30]]);
    /* an order he added himself: the shop's row takes off its returns too */
    const hand = { id: 5001, customer: "H", phone: "0790000000", status: "delivered", channel: 0, pay: "cash", created: Date.now(), total: 20, items: [{ id: 1, name: "Oud", qty: 2, price: 10 }] };
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify([hand])]);
    await pool.query(`INSERT INTO order_refunds (account_id, order_no, source, amount, lines, actor) VALUES ($1, 5001, 'hand', 8, '[{"i":0,"q":1,"b":1,"n":8000}]', 'merchant')`, [s.id]);
    await syncShop(s.id);
    expect(Number((await pool.query(`SELECT total_sales FROM shops WHERE account_id = $1`, [s.id])).rows[0].total_sales)).toBe(12);
  });

  /* ---------- the money and the stock ---------- */

  it("two presses at once: one request, one answer, the stock and the money once", async () => {
    const s = await store();
    const o = await order(s);
    expect(await stock(s)).toEqual([17, 19]);
    const asked = await Promise.all([ask(s, o, [{ i: 0, q: 2 }]), ask(s, o, [{ i: 0, q: 2 }])]);
    expect(asked.map((x) => x.result).sort()).toEqual(["ok", "open"]);
    const id = (asked.find((x) => x.result === "ok") as { id: string }).id;
    const twice = async (body: unknown) => (await Promise.all([step(s, id, body), step(s, id, body)])).map((x) => x.status).sort();
    expect(await twice({ step: "accept" })).toEqual([200, 409]);
    expect(await twice({ step: "receive", stock: [true] })).toEqual([200, 409]);
    expect(await stock(s)).toEqual([19, 19]);
    expect((await step(s, id, { step: "refund", amount: 36, pay: "cash" })).body.result).toBe("amount");
    expect(await twice({ step: "refund", amount: 20, pay: "cliq" })).toEqual([200, 409]);
    expect(await refunds(s)).toEqual([{ amount: 20, part: true, undone: false }]);
    expect(await statusOf(o)).toBe("delivered");
    expect(await stock(s)).toEqual([19, 19]);
    expect(await waitMail(o.email, (x) => x.subject.includes("أُعيد"))).toBeTruthy();
  });

  it("a part, then the order refunded by its status: only the rest goes back, and undoing it takes only the rest", async () => {
    const s = await store();
    const o = await order(s);
    await through(s, o, [{ i: 0, q: 2 }]);
    const { setStoreOrderStatus } = await import("./storeOrders");
    expect((await setStoreOrderStatus(s.id, o.id, "refunded")).result).toBe("ok");
    expect(await stock(s)).toEqual([20, 20]);
    expect(await refunds(s)).toEqual([{ amount: 20, part: true, undone: false }, { amount: 15, part: false, undone: false }]);
    expect((await setStoreOrderStatus(s.id, o.id, "delivered")).result).toBe("ok");
    expect(await stock(s)).toEqual([19, 19]);
    expect(await refunds(s)).toEqual([{ amount: 20, part: true, undone: false }, { amount: 15, part: false, undone: true }]);
  });

  it("everything in one return: the order becomes refunded once, and stays so", async () => {
    const s = await store();
    const o = await order(s);
    const last = await through(s, o, [{ i: 0, q: 3 }, { i: 1, q: 1 }]);
    expect(last).toMatchObject({ offer: 35, full: true });
    expect(await statusOf(o)).toBe("refunded");
    expect(await stock(s)).toEqual([20, 20]);
    expect((await refunds(s)).map((r) => r.amount)).toEqual([35]);
    const { setStoreOrderStatus } = await import("./storeOrders");
    expect((await setStoreOrderStatus(s.id, o.id, "delivered")).result).toBe("returned");
    expect(await stock(s)).toEqual([20, 20]);
    expect(await ask(s, o, [{ i: 0, q: 1 }], "merchant")).toEqual({ result: "not-delivered" });
  });

  it("pieces he doesn't put back never enter the stock, not by a later refund either", async () => {
    const s = await store();
    const o = await order(s);
    await through(s, o, [{ i: 0, q: 2 }, { i: 1, q: 1 }], [false, true]);
    expect(await stock(s)).toEqual([17, 20]);
    const { setStoreOrderStatus } = await import("./storeOrders");
    await setStoreOrderStatus(s.id, o.id, "cancelled");
    expect(await stock(s)).toEqual([18, 20]);
  });

  it("while products are back and the money isn't, the order's status waits; before that a cancel closes the request", async () => {
    const s = await store();
    const { setStoreOrderStatus } = await import("./storeOrders");
    const o = await order(s);
    const a = (await ask(s, o, [{ i: 0, q: 1 }], "merchant")) as { id: string };
    await step(s, a.id, { step: "receive", stock: [true] });
    expect((await setStoreOrderStatus(s.id, o.id, "refunded")).result).toBe("return-open");
    const o2 = await order(s);
    const b = (await ask(s, o2, [{ i: 0, q: 1 }])) as { id: string };
    const before = await stock(s);
    expect((await setStoreOrderStatus(s.id, o2.id, "refunded")).result).toBe("ok");
    expect((await list(s)).list.find((x: { id: string }) => x.id === b.id).status).toBe("closed");
    expect((await step(s, b.id, { step: "accept" })).status).toBe(409);
    expect(await stock(s)).toEqual([before[0] + 3, before[1] + 1]);
  });

  it("a request closed by a status slip doesn't use up the order's one return, and never comes back itself", async () => {
    const s = await store();
    const { setStoreOrderStatus } = await import("./storeOrders");
    for (const [slip, by] of [["cancelled", "customer"], ["refunded", "merchant"], ["shipping", "customer"]] as const) {
      const o = await order(s);
      const before = await stock(s);
      const a = (await ask(s, o, [{ i: 0, q: 1 }], by)) as { id: string };
      expect((await setStoreOrderStatus(s.id, o.id, slip)).result).toBe("ok");
      expect((await setStoreOrderStatus(s.id, o.id, "delivered")).result).toBe("ok");
      expect(await stock(s)).toEqual(before);
      for (const body of [{ step: "accept" }, { step: "refuse", reason: "Used" }, { step: "receive", stock: [true] }, { step: "refund", amount: 1, pay: "cash" }]) expect((await step(s, a.id, body)).status).toBe(409);
      /* two tabs at once: still one */
      const again = await Promise.all([ask(s, o, [{ i: 0, q: 1 }], by), ask(s, o, [{ i: 0, q: 1 }], by)]);
      expect(again.map((x) => x.result).sort()).toEqual(["ok", "open"]);
      const id = (again.find((x) => x.result === "ok") as { id: string }).id;
      if (by === "customer") expect((await step(s, id, { step: "accept" })).status).toBe(200);
      expect((await step(s, id, { step: "receive", stock: [true] })).status).toBe(200);
      expect((await step(s, id, { step: "refund", amount: 10, pay: "cash" })).status).toBe(200);
      expect(await stock(s)).toEqual([before[0] + 1, before[1]]);
      expect(await ask(s, o, [{ i: 0, q: 1 }], "merchant")).toEqual({ result: "many" });
    }
  });

  it("the emailed link finds its store after its link changes, while it is paused, and never while suspended", async () => {
    const s = await store();
    const o = await order(s);
    const { returnLinkFor } = await import("./returns");
    const { url } = (await returnLinkFor(s.id, o.id, s.slug))!;
    expect(new URL(url).pathname + new URL(url).search).toBe("/return");
    const token = url.split("#r=")[1];
    const { POST } = await import("@/app/api/public/return/route");
    const find = async (t: unknown) => {
      const r = await POST(req("/api/public/return", "POST", { token: t }));
      return { status: r.status, body: await r.json() };
    };
    expect(await find(token)).toEqual({ status: 200, body: { result: "ok", slug: s.slug } });
    expect((await find("x".repeat(43))).status).toBe(404);
    expect((await find(5)).status).toBe(400);
    const moved = `${s.slug}-b`;
    await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [s.id, moved]);
    expect((await find(token)).body.slug).toBe(moved);
    expect((await pub("open", moved, { token })).status).toBe(200);
    /* a link past its days still leads to its store, where a code opens the order */
    await pool.query(`UPDATE order_return_links SET expires_at = now() - interval '1 hour' WHERE account_id = $1`, [s.id]);
    expect([(await find(token)).status, (await pub("open", moved, { token })).status]).toEqual([200, 404]);

    const { publicStore, returnsWhilePaused, storeRows } = await import("./publicStore");
    const paused = async () => returnsWhilePaused((await storeRows(moved))!);
    expect(await paused()).toBeNull();
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
    expect((await publicStore(moved))?.status).toBe("paused");
    expect(await paused()).toMatchObject({ status: "open", products: [], setup: { slug: moved, phone: "", shipping: null } });
    /* never opened yet, or not published: no return page */
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-maintenance', '{"ready":true}')`, [s.id]);
    expect(await paused()).toBeNull();
    await pool.query(`DELETE FROM store_data WHERE account_id = $1 AND key = 'seen-maintenance'`, [s.id]);
    await pool.query(`UPDATE shops SET published = false WHERE account_id = $1`, [s.id]);
    expect(await paused()).toBeNull();
    await pool.query(`UPDATE shops SET published = true, status = 'suspended' WHERE account_id = $1`, [s.id]);
    expect(await paused()).toBeNull();
    expect((await find(token)).status).toBe(404);
  });

  it("the shopper's order says how delivery stands: the store confirms the fee, or nothing is delivered", async () => {
    const s = await store();
    const o = await order(s, [{ id: 1, qty: 1 }], false);
    const m = await import("./shoppers");
    const { savedMobile } = await import("@/components/phone");
    const mine = async (set: string) => {
      await pool.query(`UPDATE store_orders SET ${set} WHERE id = $1`, [o.id]);
      const { fulfil, delivery, feeOpen, noShip } = (await m.shopperOrders({ hash: m.shopperKey(savedMobile(o.phone)) }))[0];
      return { fulfil, delivery, feeOpen, noShip };
    };
    expect(await mine("fulfil = 'pickup'")).toEqual({ fulfil: "pickup", delivery: 0, feeOpen: undefined, noShip: undefined });
    expect(await mine("fulfil = 'delivery', ship_by = 'own', fee_open = true, delivery_fee = 0")).toEqual({ fulfil: "delivery", delivery: 0, feeOpen: true, noShip: undefined });
    expect(await mine("fee_open = false")).toEqual({ fulfil: "delivery", delivery: 0, feeOpen: undefined, noShip: undefined });
    expect(await mine("fee_open = NULL, delivery_fee = 2.5")).toEqual({ fulfil: "delivery", delivery: 2.5, feeOpen: undefined, noShip: undefined });
    expect(await mine("ship_by = 'none', delivery_fee = 0")).toEqual({ fulfil: "delivery", delivery: 0, feeOpen: undefined, noShip: true });
  });

  it("the customer's page: a second press finds the request it saved, and an order that ended says how", async () => {
    const s = await store();
    const o = await order(s);
    const cookie = await shopperCookie(o.phone);
    const { setStoreOrderStatus } = await import("./storeOrders");
    const see = async (x: Placed, c = cookie) => (await pub("open", s.slug, { number: x.number }, { cookie: c })).body.order;
    const press = () => pub("", s.slug, { number: o.number, lines: [{ i: 0, q: 3 }, { i: 1, q: 1 }], reason: "damaged" }, { cookie });
    expect((await press()).status).toBe(200);
    expect(await press()).toEqual({ status: 409, body: { result: "open" } });
    expect(await see(o)).toMatchObject({ state: "open", returns: [{ status: "requested" }] });
    /* the store stops taking requests: his own is still being worked on, for both */
    const { orderToReturn, saveStoreReturns } = await import("./returns");
    await saveStoreReturns(s.id, { ask: false, days: 7, except: [], digital: false });
    expect((await see(o)).state).toBe("open");
    expect(await ask(s, o, [{ i: 0, q: 1 }], "merchant")).toEqual({ result: "open" });
    expect((await orderToReturn(s.id, "store", o.number))?.state).toBe("open");
    const { id } = (await list(s)).list[0];
    await step(s, id, { step: "accept" });
    await step(s, id, { step: "receive", stock: [true, true] });
    await step(s, id, { step: "refund", amount: 35, pay: "cash" });
    const done = await see(o);
    expect(done).toMatchObject({ state: "refunded", returns: [{ status: "refunded", amount: 35 }] });
    expect(done.lines.map((l: { left: number }) => l.left)).toEqual([0, 0]);
    await saveStoreReturns(s.id, { ask: true, days: 7, except: [], digital: false });
    for (const [st, state] of [["cancelled", "cancelled"], ["refunded", "refunded"]] as const) {
      const x = await order(s);
      expect((await setStoreOrderStatus(s.id, x.id, st)).result).toBe("ok");
      expect((await see(x, await shopperCookie(x.phone))).state).toBe(state);
      expect(await ask(s, x, [{ i: 0, q: 1 }])).toEqual({ result: "not-delivered" });
    }
    const waiting = await order(s, undefined, false);
    expect((await see(waiting, await shopperCookie(waiting.phone))).state).toBe("not-delivered");
  });

  it("both sides know whether the order has an email", async () => {
    const s = await store();
    const [o, none] = [await order(s), await order(s)];
    await pool.query(`UPDATE store_orders SET customer_email = '' WHERE id = $1`, [none.id]);
    const hand = { id: 5002, customer: "H", phone: "0790000000", status: "delivered", channel: 0, pay: "cash", created: Date.now(), total: 10, items: [{ id: 1, name: "Oud", qty: 1, price: 10 }] };
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify([hand])]);
    const { askReturn } = await import("./returns");
    for (const [x, mail] of [[o, true], [none, false]] as const) {
      expect((await pub("open", s.slug, { number: x.number }, { cookie: await shopperCookie(x.phone) })).body.order.mail).toBe(mail);
      await ask(s, x, [{ i: 0, q: 1 }]);
    }
    expect((await askReturn({ accountId: s.id, source: "hand", number: 5002 }, { lines: [{ i: 0, q: 1 }], reason: "other" }, "merchant")).result).toBe("ok");
    expect((await list(s)).list.map((r: { number: number; mail: boolean }) => [r.number, r.mail])).toEqual([[5002, false], [none.number, false], [o.number, true]]);
  });

  it("a hand order's last refund makes it refunded with it, one of a part does not, and no second refund is written", async () => {
    const s = await store();
    const hand = (id: number, status: string) => ({ id, customer: "H", phone: "0790000000", status, channel: 0, pay: "cash", created: Date.now(), total: 20, items: [{ id: 1, name: "Oud", qty: 2, price: 10 }] });
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [s.id, JSON.stringify([hand(5003, "delivered"), hand(5004, "delivered")])]);
    const { askReturn } = await import("./returns");
    for (const [number, q] of [[5003, 2], [5004, 1]] as const) {
      const a = (await askReturn({ accountId: s.id, source: "hand", number }, { lines: [{ i: 0, q }], reason: "other" }, "merchant")) as { id: string };
      expect((await step(s, a.id, { step: "receive", stock: [true] })).status).toBe(200);
      expect((await step(s, a.id, { step: "refund", amount: q * 10, pay: "cash" })).status).toBe(200);
      /* its answer lost and sent again: nothing twice */
      expect((await step(s, a.id, { step: "refund", amount: q * 10, pay: "cash" })).status).not.toBe(200);
    }
    const { savedValue } = await import("./store/values");
    const kept = JSON.parse((await savedValue(pool, s.id, "seen-orders"))!) as { id: number; status: string }[];
    expect(kept.map((o) => [o.id, o.status])).toEqual([[5003, "refunded"], [5004, "delivered"]]);
    expect((await refunds(s)).map((r) => r.amount)).toEqual([20, 10]);
  });

  it("an order of many pieces is new like any other; one saved as \"review\" before that status went becomes new, its history too", async () => {
    const s = await store();
    const o = await order(s, [{ id: 1, qty: 9 }, { id: 2, qty: 4 }], false);
    expect(await statusOf(o)).toBe("pending");
    /* as an older database holds it: the status still allowed, an order in it and its history */
    await pool.query(`ALTER TABLE store_orders DROP CONSTRAINT IF EXISTS store_orders_status_check`);
    await pool.query(`UPDATE store_orders SET status = 'review' WHERE id = $1`, [o.id]);
    await pool.query(`UPDATE order_status_history SET to_value = 'review' WHERE store_order_id = $1`, [o.id]);
    await pool.query((await import("./schema")).DIWAN_SCHEMA);
    expect(await statusOf(o)).toBe("pending");
    const { setStoreOrderStatus } = await import("./storeOrders");
    for (const st of ["processing", "shipping", "delivered"]) expect(await setStoreOrderStatus(s.id, o.id, st)).toMatchObject({ result: "ok" });
    expect(await stock(s)).toEqual([11, 16]);
    const { rows } = await pool.query(`SELECT from_value, to_value FROM order_status_history WHERE store_order_id = $1 AND field = 'status' ORDER BY id`, [o.id]);
    expect(rows.map((r) => `${r.from_value ?? ""}>${r.to_value}`)).toEqual([">pending", "pending>processing", "processing>shipping", "shipping>delivered"]);
  });

  it("one return per order: none after it, and after a refusal only the merchant can open it", async () => {
    const s = await store();
    const o = await order(s);
    const a = (await ask(s, o, [{ i: 0, q: 1 }])) as { id: string };
    expect((await step(s, a.id, { step: "refuse", reason: "" })).status).toBe(400);
    expect((await step(s, a.id, { step: "refuse", reason: "Used" })).status).toBe(200);
    expect(await ask(s, o, [{ i: 0, q: 1 }])).toEqual({ result: "many" });
    expect(await stock(s)).toEqual([17, 19]);
    expect(await refunds(s)).toEqual([]);
    expect((await ask(s, o, [{ i: 0, q: 1 }], "merchant")).result).toBe("ok");
    const o2 = await order(s);
    await through(s, o2, [{ i: 0, q: 1 }]);
    expect(await ask(s, o2, [{ i: 0, q: 1 }])).toEqual({ result: "many" });
    expect(await ask(s, o2, [{ i: 0, q: 1 }], "merchant")).toEqual({ result: "many" });
  });

  it("the reports take off only what came back, on its day; a month closed before keeps its numbers", async () => {
    const s = await store();
    const o = await order(s);
    /* sold and delivered last month, which then closed */
    const last = new Date(Date.now() - 32 * 86_400_000);
    await pool.query(`UPDATE accounts SET created_at = $2 WHERE id = $1`, [s.id, last]);
    await pool.query(`UPDATE store_orders SET created_at = $2, delivered_at = $2, first_delivered_at = $2 WHERE id = $1`, [o.id, last]);
    await pool.query(`UPDATE order_status_history SET changed_at = $2 WHERE store_order_id = $1`, [o.id, last]);
    const { closedMonths, storeInputs } = await import("./closedMonths");
    const { storeToday } = await import("@/components/jordanTime");
    const month = storeToday(last).slice(0, 7) as never;
    const before = JSON.stringify((await closedMonths(s.id, [month])).get(month));
    expect(before?.length ?? 0).toBeGreaterThan(100);
    const start = Date.now();
    const a = (await ask(s, o, [{ i: 0, q: 2 }], "merchant")) as { id: string };
    await step(s, a.id, { step: "receive", stock: [true] });
    expect((await step(s, a.id, { step: "refund", amount: 18, pay: "cash" })).status).toBe(200);
    expect(JSON.stringify((await closedMonths(s.id, [month])).get(month))).toBe(before);
    const { orders } = await storeInputs(s.id, pool as never);
    const list = orders as unknown as CountedOrder[];
    expect(refundsIn(list, { from: 0, to: start - 1000 })).toMatchObject({ count: 0, amount: 0 });
    expect(refundsIn(list, { from: start - 1000, to: Date.now() + 1000 })).toMatchObject({ count: 1, amount: 18, net: 18, cogs: 8 });
  });
  it("the store's page promises the days it accepts, open or paused, and none when its customers can't ask", async () => {
    await setReturns();
    const s = await store();
    const { publicStore, returnsWhilePaused, storeRows } = await import("./publicStore");
    const { saveStoreReturns } = await import("./returns");
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-pages', $2)`, [s.id, JSON.stringify([{ id: 1, type: 1, legal: "returns", auto: true, published: true, footer: true, title: { en: "R", ar: "ر" }, content: { en: "", ar: "" }, created: Date.now() }])]);
    type Shown = { returns?: true; returnDays?: number; pages: { content: { en: string; ar: string } }[] };
    const open = async () => (await publicStore(s.slug)) as unknown as Shown;
    expect(await open()).toMatchObject({ returns: true, returnDays: 7 });
    expect(await saveStoreReturns(s.id, { ask: true, days: 14, except: [], digital: false })).toBe("ok");
    expect(await open()).toMatchObject({ returns: true, returnDays: 14 });
    expect((await open()).pages[0].content.en).toContain("within 14 days");
    expect((await open()).pages[0].content.ar).toContain("خلال 14 يومًا");
    await pool.query(`UPDATE shops SET paused = true WHERE account_id = $1`, [s.id]);
    expect(((await returnsWhilePaused((await storeRows(s.slug))!)) as unknown as Shown).pages[0].content.en).toContain("within 14 days");
    await pool.query(`UPDATE shops SET paused = false WHERE account_id = $1`, [s.id]);
    await saveStoreReturns(s.id, { ask: false, days: 14, except: [], digital: false });
    const none = await open();
    expect([none.returns, none.returnDays]).toEqual([undefined, undefined]);
    expect(none.pages[0].content.en).not.toMatch(/within \d+ days/);
    await saveStoreReturns(s.id, { ask: true, days: 14, except: [], digital: false });
    await setReturns({ on: false });
    expect((await open()).returnDays).toBeUndefined();
    await setReturns();
  });

  it("best selling counts a product with no limit, and a cancel or a return takes off what was counted", async () => {
    const { setStoreOrderStatus } = await import("./storeOrders");
    const s = await store();
    /* the second product has no limit */
    await pool.query(`UPDATE store_data SET value = replace(value, '"price":5,"quantity":20', '"price":5,"unlimited":true,"quantity":0') WHERE account_id = $1 AND key = 'seen-products'`, [s.id]);
    const read = async () => JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [s.id])).rows[0].value) as { quantity: number; soldOnline?: Record<string, number> }[];
    const counted = async () => (await read()).map((p) => p.soldOnline?.[""] ?? 0);
    const items = async (o: Placed) => (await pool.query(`SELECT items FROM store_orders WHERE id = $1`, [o.id])).rows[0].items as { took?: number; sold?: number }[];
    const a = await order(s, [{ id: 2, qty: 4 }, { id: 1, qty: 2 }]);
    expect(await counted()).toEqual([2, 4, 0]);
    expect((await items(a)).map((x) => [x.took, x.sold])).toEqual([[0, 4], [2, undefined]]);
    expect((await read())[1].quantity).toBe(0);

    /* cancelled: exactly its own pieces off */
    const b = await order(s, [{ id: 2, qty: 3 }], false);
    expect(await setStoreOrderStatus(s.id, b.id, "processing")).toMatchObject({ result: "ok" });
    expect(await counted()).toEqual([2, 7, 0]);
    expect(await setStoreOrderStatus(s.id, b.id, "cancelled")).toMatchObject({ result: "ok" });
    expect(await counted()).toEqual([2, 4, 0]);

    /* one confirmed before this counted nothing for it, so its cancel takes nothing off */
    const old = await order(s, [{ id: 2, qty: 2 }], false);
    expect(await setStoreOrderStatus(s.id, old.id, "processing")).toMatchObject({ result: "ok" });
    await pool.query(`UPDATE store_orders SET items = jsonb_set(items, '{0}', (items->0) - 'sold') WHERE id = $1`, [old.id]);
    expect(await setStoreOrderStatus(s.id, old.id, "cancelled")).toMatchObject({ result: "ok" });
    expect(await counted()).toEqual([2, 6, 0]);

    /* one piece of each back to stock */
    await through(s, a, [{ i: 0, q: 1 }, { i: 1, q: 1 }]);
    expect(await counted()).toEqual([1, 5, 0]);
    expect((await items(a)).map((x) => [x.took, x.sold])).toEqual([[0, 3], [1, undefined]]);
    expect((await read())[1].quantity).toBe(0);
  }, 60_000);
});
