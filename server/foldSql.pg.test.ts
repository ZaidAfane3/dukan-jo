/* foldSql folds a column exactly as foldText folds the words typed. It writes a few rows on a real Postgres: runs only with
   LOCAL_PG=1 and a DATABASE_URL on this computer whose database name ends in _test. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { foldText } from "@/components/foldText";
import { foldLike, foldSql } from "./foldSql";

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /^postgres(ql)?:\/\/[^/]*(127\.0\.0\.1|localhost)[^/]*\/[^?]*_test(\?|$)/.test(url);

describe.skipIf(!ok)("foldSql", () => {
  let pool: import("pg").Pool;
  beforeAll(async () => {
    const pg = (await import("pg")).default;
    pool = new pg.Pool({ connectionString: url });
  });
  afterAll(() => pool?.end());
  const TEXTS = ["أَحْمَد عَوْدَة", "إيمان", "آلاء", "ليلى", "متجـــر الورد", "مؤمن وهيئة", "Café ÉLAN", "متجر ٢٤", "دكان ۲۴", "ٱلنور", "a\u200fb", "100%_\\"];
  it("the same text as in the app", async () => {
    for (const t of TEXTS) expect((await pool.query(`SELECT ${foldSql("x.v")} AS f FROM (SELECT $1::text AS v) x`, [t])).rows[0].f, t).toBe(foldText(t));
  });
  it("Diwan's own searches run and find a store by its name in either form", async () => {
    const { db } = await import("./db");
    const p = await db();
    const n = String(Date.now()).slice(-8);
    const ar = n.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
    const a = await p.query("INSERT INTO accounts (email, password_hash, name, phone) VALUES ($1, 'x', 'Owner', '') RETURNING id", [`a${n}@example.test`]);
    await p.query("INSERT INTO shops (account_id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (account_id) DO UPDATE SET name = EXCLUDED.name, slug = EXCLUDED.slug", [a.rows[0].id, `متجر أحمد ${ar}`, `ahmad-${n}`]);
    const { shopListSql } = await import("./shops");
    for (const q of [`احمد ${n}`, n, ar, `ahmad-${ar}`]) {
      const { sql, params } = shopListSql(new URLSearchParams({ q }));
      expect((await p.query(`SELECT count(*)::int AS n ${sql}`, params)).rows[0].n, q).toBe(1);
    }
    const { listTickets } = await import("./tickets");
    await expect(listTickets(new URLSearchParams({ q: "#١٢" }), ["support"], "1")).resolves.toBeTruthy();
    const { listShipOrders } = await import("./shipOrders");
    await expect(listShipOrders("waiting", "#١٢", null)).resolves.toBeTruthy();
    /* the two searches that live in their routes */
    const { NextRequest, NextResponse } = await import("next/server");
    const HOST = "localhost:3999";
    const req = (path: string, cookie = "") => new NextRequest(`http://${HOST}${path}`, { headers: { host: HOST, cookie } });
    const hash = await (await import("./auth")).hashPassword("Search-test-1!");
    const s = await p.query("INSERT INTO staff (email, name, role, password_hash) VALUES ($2, 'Staff', 'owner', $1) RETURNING id", [hash, `s${n}@example.test`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    const cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    const at = { params: Promise.resolve({}) } as never;
    const shops = await (await import("@/app/api/diwan/announcements/shops/route")).GET(req(`/x?q=${encodeURIComponent(`احمد ${ar}`)}`, cookie), at);
    expect((await shops.json()).shops).toHaveLength(1);
    await p.query("INSERT INTO payments (account_id, amount, method, reference, paid_on, note, marked_by) VALUES ($1, 5, 'cliq', $3, now(), '', $2)", [a.rows[0].id, s.rows[0].id, `حوالة ${ar}`]);
    for (const q of [`احمد ${n}`, `حواله ${n}`]) {
      const pay = await (await import("@/app/api/diwan/payments/route")).GET(req(`/x?q=${encodeURIComponent(q)}`, cookie), at);
      const body = await pay.json();
      expect([pay.status, body.rows.length], JSON.stringify(body).slice(0, 300)).toEqual([200, 1]);
    }
  }, 60_000);
  it("finds each by what is typed, and keeps %, _ and \\ ordinary", async () => {
    const hit = async (v: string, q: string) => (await pool.query(`SELECT ${foldSql("x.v")} LIKE $2 AS y FROM (SELECT $1::text AS v) x`, [v, foldLike(q)])).rows[0].y;
    expect(await hit("أَحْمَد عَوْدَة", "احمد عوده")).toBe(true);
    expect(await hit("متجر 24", "٢٤")).toBe(true);
    expect(await hit("Café", "cafe")).toBe(true);
    expect(await hit("100 off", "100%_")).toBe(false);
    expect(await hit("100%_", "100%_")).toBe(true);
    expect((await pool.query(`SELECT ${foldSql("NULL::text")} AS f`)).rows[0].f).toBeNull();
  });
});
