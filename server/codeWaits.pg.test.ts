/* On a real Postgres: a discount code that takes nothing off an order (components/discounts.ts), from the cart's total to
   the order kept; and a Diwan ticket reply or store note sent twice with one key is kept once (server/onceKey.ts). It
   writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this
   computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_codes_test npx vitest run server/codeWaits.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { priceDiscounts } from "@/components/discounts";
import type { Coupon } from "@/components/records";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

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

describe.skipIf(!ok)("codes that wait, and replies sent twice, on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const codes: Partial<Coupon>[] = [
    { id: "p10", method: "auto", name: "Ten", code: "", dtype: "prod", kind: "percent", value: 10, picks: [1], comb: { prod: true } },
    { id: "fd", code: "FREESHIP", dtype: "ship", kind: "shipping", value: 0, cities: ["Amman"] },
    { id: "p5", code: "PROD5", dtype: "prod", kind: "percent", value: 5, picks: [1], comb: { prod: true } },
  ];
  const coupons = codes.map((c) => ({ type: 0, name: "", minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, ...c })) as Coupon[];
  const store = async () => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`c${k}@example.test`, `+9624${k}`])).rows[0].id);
    const slug = `code-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, phone: "0791234567", done: [true, true, true, true, true, true], pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: ["cash"], shipping: { mode: "seen", kind: 0, name: "", phone: "0791234567", city: "Amman", address: "Street 1" } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "Oud", price: 50, quantity: 90, kind: "standard" }]], ["seen-storefront", {}], ["seen-coupons", coupons]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug };
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);

  it.each([
    ["FREESHIP on a pickup", "FREESHIP", { fulfil: "pickup" }, 45, null, ["p10"]],
    ["FREESHIP for Irbid", "FREESHIP", { fulfil: "delivery", city: "Irbid", address: "Street 9" }, 48, null, ["p10"]],
    ["FREESHIP for Amman", "FREESHIP", { fulfil: "delivery", city: "Amman", address: "Street 9" }, 50, "FREESHIP", ["fd"]],
    ["a product code a better discount beats", "PROD5", { fulfil: "pickup" }, 45, null, ["p10"]],
  ] as const)("%s: the order is taken at the cart's total, and an unused code keeps its use", async (_what, coupon, at, total, kept, used) => {
    const s = await store();
    const delivery = at.fulfil === "delivery";
    const cart = priceDiscounts({ list: coupons, code: coupon, lines: [{ id: 1, qty: 1, price: 50 }], delivery, city: "city" in at ? at.city : "", fee: 3, customer: null });
    const shown = 50 - cart.discount + (delivery && !cart.freeDelivery ? 3 : 0);
    expect(shown).toBe(total);
    const { placeStoreOrder } = await import("./storeOrders");
    const r = await placeStoreOrder(s.slug, { lines: [{ id: 1, qty: 1 }], coupon, expect: shown, customer: { name: "Sara Test", phone: `079${1_000_000 + (++n % 8_999_999)}`, pay: "cash", ...at }, lang: "en" });
    expect(r, JSON.stringify(r)).toMatchObject({ status: 200, body: { order: { total, coupon: kept } } });
    const row = (await pool.query(`SELECT total::float8 AS total, coupon, discounts FROM store_orders WHERE account_id = $1`, [s.id])).rows[0];
    expect(row).toMatchObject({ total, coupon: kept });
    expect((row.discounts as { id: string }[]).map((d) => d.id)).toEqual(used);
    const { open } = await import("./crypto");
    const saved = JSON.parse(open((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [s.id])).rows[0].value) ?? "[]") as Coupon[];
    expect(saved.filter((c) => c.used > 0).map((c) => c.id)).toEqual(used);
  }, 30_000);

  it("a reply, a note on the ticket and a note on the store: once per key, also two at the same time", async () => {
    const s = await store();
    const staffId = String((await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`cs${++n}@example.test`])).rows[0].id);
    let ip = 0;
    let cookie = "";
    const req = (path: string, { requestKey, ...body }: { requestKey?: string } & Record<string, unknown>) => new NextRequest(`http://${HOST}${path}`, { method: "POST", headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++ip}`, ...(requestKey ? { "x-request-key": requestKey } : {}) }, body: JSON.stringify(body) });
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/", {}), staffId, "none", true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    const number = String((await pool.query(`INSERT INTO tickets (account_id, subject) VALUES ($1, 'Help') RETURNING number`, [s.id])).rows[0].number);
    const { POST: reply } = await import("@/app/api/diwan/tickets/[number]/reply/route");
    const { POST: note } = await import("@/app/api/diwan/shops/[id]/notes/route");
    const say = (body: Record<string, unknown>) => reply(req(`/api/diwan/tickets/${number}/reply`, { pictures: [], internal: false, ...body }), { params: Promise.resolve({ number }) } as never);
    const write = (body: Record<string, unknown>) => note(req(`/api/diwan/shops/${s.id}/notes`, body), { params: Promise.resolve({ id: s.id }) } as never);
    const count = async (sql: string) => Number((await pool.query(sql, [sql.includes("tickets") ? number : s.id])).rows[0].n);
    const messages = () => count(`SELECT count(*) AS n FROM ticket_messages m JOIN tickets t ON t.id = m.ticket_id WHERE t.number = $1`);
    const notes = () => count(`SELECT count(*) AS n FROM shop_notes WHERE account_id = $1`);

    const two = await Promise.all([say({ body: "Hello", requestKey: "reply-key-1" }), say({ body: "Hello", requestKey: "reply-key-1" })]);
    expect(two.map((r) => r.status)).toEqual([200, 200]);
    expect((await say({ body: "Hello", requestKey: "reply-key-1" })).status).toBe(200);
    expect(await messages()).toBe(1);
    expect((await say({ body: "Hello", requestKey: "reply-key-2" })).status).toBe(200);
    expect((await say({ body: "Only us", internal: true, requestKey: "reply-key-3" })).status).toBe(200);
    expect((await say({ body: "An older page" })).status).toBe(200);
    expect(await messages()).toBe(4);

    const both = await Promise.all([write({ body: "Call him", requestKey: "note-key-01" }), write({ body: "Call him", requestKey: "note-key-01" })]);
    const rows = await Promise.all(both.map((r) => r.json()));
    expect(rows[0].row.id).toBe(rows[1].row.id);
    expect(await notes()).toBe(1);
    expect((await write({ body: "Call him", requestKey: "note-key-02" })).status).toBe(200);
    expect(await notes()).toBe(2);
  }, 30_000);
});
