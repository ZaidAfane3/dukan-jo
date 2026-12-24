/* Whose order may change the name on a shopper's account (server/shoppers.ts), through the real order route on a real
   Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from
   .env.local) of a database on this computer whose name ends in _test, made for it. */
import { NextRequest, NextResponse } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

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

describe.skipIf(!ok)("the name on a shopper's account", () => {
  let pool: import("pg").Pool;
  let slug = "";
  let n = Date.now() % 1_000_000;
  let net = 0;
  const req = (body?: unknown, cookie = "") =>
    new NextRequest(`http://${HOST}/x`, {
      method: body ? "POST" : "GET",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", cookie, "x-forwarded-for": `2001:db8:${(++net).toString(16)}:5::1` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const mobile = () => `079${1_000_000 + (++n * 7919) % 8_999_999}`;
  async function order(phone: string, name: string, cookie = "") {
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const r = await POST(req({ lines: [{ id: 1, qty: 1 }], customer: { name, phone, pay: "cash", fulfil: "pickup" }, lang: "en" }, cookie), { params: Promise.resolve({ slug }) });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  }
  const idOf = async (phone: string) => String((await (await import("./shoppers")).shopperByPhone(`+962${phone.slice(1)}`))?.id);
  const nameOf = async (phone: string) => (await (await import("./shoppers")).shopperProfile(await idOf(phone)))?.name;
  async function signIn(phone: string) {
    const res = NextResponse.json({});
    await (await import("./shoppers")).startShopperSession(res, req(), await idOf(phone));
    return res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`s${k}@example.test`, `+9627${k}`])).rows[0].id);
    slug = `names-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro')`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash"] };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "P", price: 10, quantity: 500, kind: "standard" }]], ["seen-storefront", {}]] as const)
      await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 120_000);
  afterAll(async () => void (await pool?.end()));

  it("before anyone signed in to it, it is the latest order's", async () => {
    const phone = mobile();
    await order(phone, "Wrong Person");
    await order(phone, "Ahmad Ali");
    expect(await nameOf(phone)).toBe("Ahmad Ali");
  });

  it("once its owner signed in, a stranger's order with his mobile leaves it; his own order changes it", async () => {
    const phone = mobile();
    await order(phone, "Ahmad Ali");
    const mine = await signIn(phone);
    await order(phone, "Some Stranger");
    expect(await nameOf(phone)).toBe("Ahmad Ali");
    /* a stranger signed in to an account of his own is still a stranger here */
    const his = mobile();
    await order(his, "Another Shopper");
    await order(phone, "Another Stranger", await signIn(his));
    expect(await nameOf(phone)).toBe("Ahmad Ali");
    expect(await nameOf(his)).toBe("Another Shopper");
    await order(phone, "Ahmad Saleh", mine);
    expect(await nameOf(phone)).toBe("Ahmad Saleh");
    /* and his order for someone else's mobile doesn't rename him */
    await order(mobile(), "My Sister", mine);
    expect(await nameOf(phone)).toBe("Ahmad Saleh");
  });

  it("an account with no name takes the first that comes", async () => {
    const phone = mobile();
    await order(phone, "Ahmad Ali");
    await signIn(phone);
    await pool.query(`UPDATE shopper_accounts SET name = NULL WHERE id = $1`, [await idOf(phone)]);
    await order(phone, "Ahmad Ali");
    expect(await nameOf(phone)).toBe("Ahmad Ali");
  });
});
