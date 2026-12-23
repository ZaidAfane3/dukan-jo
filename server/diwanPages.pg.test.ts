/* Bastah's pages and pop-ups edited by two staff, a live page's words, and the newest lines of a store's page in Diwan, on a
   real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database
   on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_pages_test npx vitest run server/diwanPages.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  emailOn: () => false,
  sendEmail: async () => undefined,
  sendEmailSoon: () => undefined,
  sendEmailBatch: async () => 200,
}));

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
const PASSWORD = "Saves-test-1!";

describe.skipIf(!ok)("Diwan's pages, pop-ups and a store's page", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let ipN = 0;
  const req = (path: string, method = "GET", body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.2.0.${++ipN % 250}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const read = async (r: Response) => ({ status: r.status, body: await r.json() });
  const at = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`w${++n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("a page: a live one keeps its text in both languages, and an edit never goes over another's", async () => {
    const list = await import("@/app/api/diwan/pages/route");
    const one = await import("@/app/api/diwan/pages/[id]/route");
    const words = { slug: `p-${++n}`, titleEn: "T", titleAr: "ع", summaryEn: "", summaryAr: "", bodyEn: "Text", bodyAr: "نص", inMenu: false, sort: "100", audience: { all: true } };
    const made = await read(await list.POST(req("/api/diwan/pages", "POST", { ...words, requestKey: `page-key-${n}-0000000` }), at("")));
    expect(made.status).toBe(200);
    const { id } = made.body.row;
    const go = async (body: object) => read(await one.PATCH(req(`/api/diwan/pages/${id}`, "PATCH", body), at(id)));
    const was = Object.fromEntries(Object.keys(words).map((k) => [k, made.body.row[k]]));
    /* a draft may be half written */
    expect((await go({ ...words, bodyAr: "", was })).status).toBe(200);
    expect(await go({ status: "live" })).toEqual({ status: 409, body: { result: "not-ready", field: "bodyAr" } });
    /* another staff member's form, filled before that save */
    expect(await go({ ...words, titleEn: "Mine", was })).toMatchObject({ status: 409, body: { result: "changed", row: { titleEn: "T", bodyAr: "" } } });
    expect((await go({ ...words, was: { ...was, bodyAr: "" } })).status).toBe(200);
    /* sent again after a lost answer; publishing it meanwhile changed none of its words */
    expect((await go({ status: "live" })).status).toBe(200);
    expect((await go({ ...words, was: { ...was, bodyAr: "" } })).status).toBe(200);
    for (const field of ["bodyEn", "bodyAr"]) expect(await go({ ...words, [field]: " ", was })).toEqual({ status: 409, body: { result: "not-ready", field } });
    const both = await Promise.all([go({ ...words, titleEn: "A", was }), go({ ...words, titleEn: "B", was })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    /* a page of the browser from before `was` */
    expect((await go({ ...words, titleEn: "Old" })).status).toBe(200);
    await pool.query(`DELETE FROM dukkan_pages WHERE id = $1`, [id]);
  });

  it("a pop-up: an edit never goes over another's, with its picture in it", async () => {
    const list = await import("@/app/api/diwan/popups/route");
    const one = await import("@/app/api/diwan/popups/[id]/route");
    const words = { template: "card", placement: "home", slots: { title: { en: "T", ar: "ع" }, body: { en: "B", ar: "ن" } }, audience: { all: true }, startsAt: "2026-12-01T10:00:00.000Z", endsAt: "", priority: "0" };
    const made = await read(await list.POST(req("/api/diwan/popups", "POST", { ...words, requestKey: `popup-key-${++n}-000000` }), at("")));
    expect(made.status).toBe(200);
    const { id } = made.body.row;
    const go = async (body: object) => read(await one.PATCH(req(`/api/diwan/popups/${id}`, "PATCH", body), at(id)));
    const was = Object.fromEntries(Object.keys(words).map((k) => [k, made.body.row[k]]));
    const mine = { ...words, priority: "5", was };
    expect((await go(mine)).status).toBe(200);
    expect((await go(mine)).status).toBe(200);
    expect(await go({ ...words, priority: "7", was })).toMatchObject({ status: 409, body: { result: "changed", row: { priority: 5 } } });
    expect((await go({ status: "live" })).status).toBe(200);
    /* released after its start: it starts now, so a form filled before that is refused (it would bring the old start back) */
    const old = await go({ ...words, priority: "7", was: { ...was, priority: 5 } });
    expect(old).toMatchObject({ status: 409, body: { result: "changed", row: { priority: 5, status: "live" } } });
    const { startsAt } = old.body.row;
    expect(new Date(startsAt).getTime()).toBeGreaterThan(new Date(words.startsAt).getTime());
    expect((await go({ ...words, startsAt, priority: "7", was: { ...was, startsAt, priority: 5 } })).status).toBe(200);
    await pool.query(`DELETE FROM popups WHERE id = $1`, [id]);
  });

  it("a store's page gets as many of each log as its history shows", async () => {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`d${k}@example.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT DO NOTHING`, [id]);
    const { audit } = await import("./staff");
    const me = String((await pool.query(`SELECT id FROM staff ORDER BY id DESC LIMIT 1`)).rows[0].id);
    for (let i = 0; i < 9; i++) await audit(req("/"), me, "shop.pause", { type: "shop", id }, id, { i });
    const { GET } = await import("@/app/api/diwan/shops/[id]/route");
    const r = await read(await GET(req(`/api/diwan/shops/${id}`), at(id)));
    expect(r.status).toBe(200);
    expect(r.body.activity.rows).toHaveLength(8);
  });
});
