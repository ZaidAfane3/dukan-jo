/* Diwan's daily lists on a real Postgres: a report added once per key, every document reachable, and exports that say how
   many match. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on
   this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_daily_test npx vitest run server/diwanDaily.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

/* a small limit, so a cut file takes a few rows */
vi.mock("@/components/diwan/exportCut", async (real) => ({ ...(await real<typeof import("@/components/diwan/exportCut")>()), EXPORT_MAX: 3 }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /^postgres(ql)?:\/\/[^/]*(127\.0\.0\.1|localhost)[^/]*\/[^?]*_test(\?|$)/.test(url);
const HOST = "localhost:3999";
const PASSWORD = "Daily-test-1!";

describe.skipIf(!ok)("Diwan's daily lists", () => {
  let pool: import("pg").Pool;
  let cookie = "";
  let shop = "";
  const n = String(Date.now()).slice(-9);
  const at = { params: Promise.resolve({}) } as never;
  const req = (p: string, body?: object) =>
    new NextRequest(`http://${HOST}${p}`, { method: body ? "POST" : "GET", headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", cookie }, body: body && JSON.stringify(body) });

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const hash = await (await import("./auth")).hashPassword(PASSWORD);
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', $2) RETURNING id`, [`daily${n}@example.test`, hash]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, req("/"), String(s.rows[0].id), hash, true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    /* its first run writes every shops row again from the store's saved data: before these rows, not over them */
    await (await import("./shops")).prepareShops();
    shop = String((await pool.query(`INSERT INTO accounts (email, name, phone, password_hash) VALUES ($1, 'Owner', '', 'none') RETURNING id`, [`shop${n}@example.test`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug) VALUES ($1, 'S', $2) ON CONFLICT (account_id) DO UPDATE SET slug = EXCLUDED.slug`, [shop, `daily-${n}`]);
  }, 60_000);

  it("the same report sent again is one report, another one is not", async () => {
    const { POST } = await import("@/app/api/diwan/complaints/route");
    const sent = { shop: `daily-${n}`, reason: "scam", body: "Takes money and never sends", requestKey: `key-${n}-first` };
    const a = await (await POST(req("/api/diwan/complaints", sent), at)).json();
    const b = await (await POST(req("/api/diwan/complaints", sent), at)).json();
    expect(a.result).toBe("ok");
    expect(b).toEqual(a);
    const count = async () => (await pool.query(`SELECT count(*)::int AS n FROM store_reports WHERE account_id = $1`, [shop])).rows[0].n;
    expect(await count()).toBe(1);
    await POST(req("/api/diwan/complaints", { ...sent, requestKey: `key-${n}-other` }), at);
    expect(await count()).toBe(2);
  });

  it("every waiting document is reached, newest first, each once", async () => {
    /* many share one moment: the order goes on by id */
    await pool.query(
      `INSERT INTO documents (public_id, account_id, kind, name, seq, status, created_at)
       SELECT encode(sha256(convert_to($2 || g, 'UTF8')), 'hex'), $1, 'other', 'd' || g, g, 'waiting', now() - (g / 100) * interval '1 minute' FROM generate_series(1, 450) g`,
      [shop, n],
    );
    const { GET } = await import("@/app/api/diwan/documents/route");
    const seen: string[] = [];
    const times: string[] = [];
    let next: string | null = "";
    let asks = 0;
    while (next !== null && asks++ < 9) {
      const j: any = await (await GET(req(`/api/diwan/documents?status=waiting&shop=${shop}${next ? `&before=${next}` : ""}`), at)).json();
      expect(j.counts.waiting).toBe(450);
      seen.push(...j.rows.map((r: { id: string }) => r.id));
      times.push(...j.rows.map((r: { createdAt: string }) => r.createdAt));
      next = j.next;
    }
    expect([asks, seen.length, new Set(seen).size]).toEqual([3, 450, 450]);
    expect(times).toEqual([...times].sort().reverse());
  });

  it("a store export cut at the limit says how many match", async () => {
    const { POST } = await import("@/app/api/diwan/shops/export/route");
    const one = await (await POST(req(`/api/diwan/shops/export?q=daily-${n}`, { myPassword: PASSWORD }), at)).json();
    expect([one.rows.length, one.total]).toEqual([1, 1]);
    await pool.query(`INSERT INTO accounts (email, name, phone, password_hash) SELECT 'bulk${n}-' || g || '@example.test', 'O', '', 'none' FROM generate_series(1, 5) g`);
    await pool.query(`INSERT INTO shops (account_id, name, slug) SELECT id, 'bulk', 'bulk${n}-' || id FROM accounts a WHERE NOT EXISTS (SELECT 1 FROM shops s WHERE s.account_id = a.id)`);
    const cut = await (await POST(req(`/api/diwan/shops/export?q=bulk${n}`, { myPassword: PASSWORD }), at)).json();
    expect([cut.rows.length, cut.total]).toEqual([3, 5]);
    await pool.query(`INSERT INTO payments (account_id, amount, method, reference, paid_on, note) SELECT $1, 1, 'cliq', '', current_date, '' FROM generate_series(1, 4)`, [shop]);
    const pay = await (await (await import("@/app/api/diwan/payments/route")).POST(req(`/api/diwan/payments?shop=${shop}`, { myPassword: PASSWORD }), at)).json();
    expect([pay.rows.length, pay.count]).toEqual([3, 4]);
  }, 120_000);
});
