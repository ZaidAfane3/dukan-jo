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
  const req = (p: string, all?: { requestKey?: string } & Record<string, unknown>) => {
    const { requestKey, ...body } = all ?? {};
    return new NextRequest(`http://${HOST}${p}`, { method: all ? "POST" : "GET", headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", cookie, ...(requestKey ? { "x-request-key": requestKey } : {}) }, body: all && JSON.stringify(body) });
  };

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

  it("a city taken off Bastah Ship's list is one line, saved in Arabic by one store and in English by another", async () => {
    const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
    const ship = SETTING_DEFAULTS.dukkan_ship;
    await pool.query(`INSERT INTO platform_settings (key, value) VALUES ('dukkan_ship', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ ...ship, cities: ship.cities.filter((c) => c.en !== "Aqaba") })]);
    for (const city of ["Aqaba", "العقبة"]) {
      const id = (await pool.query(`INSERT INTO accounts (email, name, phone, password_hash) VALUES ($1, 'O', '', 'none') RETURNING id`, [`${city}${n}@example.test`])).rows[0].id;
      await pool.query(`INSERT INTO shops (account_id, name, ship_mode, pickup_city) VALUES ($1, 'C', 'seen', $2) ON CONFLICT (account_id) DO UPDATE SET ship_mode = 'seen', pickup_city = EXCLUDED.pickup_city`, [id, city]);
    }
    const { goneCities } = await (await (await import("@/app/api/diwan/ship/route")).GET(req("/api/diwan/ship"), at)).json();
    await pool.query(`DELETE FROM platform_settings WHERE key = 'dukkan_ship'`);
    expect(goneCities).toEqual([{ city: "Aqaba", n: 2 }]);
  });

  it("the merchant's last activity follows what he can see: not a note, a priority or an assignee; Diwan's list follows all of them", async () => {
    const { addMessage } = await import("./tickets");
    const make = async (subject: string) => {
      const { rows } = await pool.query(`INSERT INTO tickets (account_id, subject, created_at, updated_at) VALUES ($1, $2, now() - interval '9 days', now() - interval '9 days') RETURNING id, number`, [shop, subject]);
      await addMessage(pool as never, String(rows[0].id), { author: "merchant", body: "Hello" });
      await pool.query(`UPDATE ticket_messages SET created_at = now() - interval '9 days' WHERE ticket_id = $1`, [rows[0].id]);
      return Number(rows[0].number);
    };
    const first = await make("One");
    const other = await make("Two");
    await pool.query(`UPDATE tickets SET updated_at = now() - interval '1 day' WHERE number = $1`, [other]);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, req("/"), shop);
    const mine = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
    const as = (p: string) => new NextRequest(`http://${HOST}${p}`, { headers: { host: HOST, cookie: mine } });
    const ctx = { params: Promise.resolve({ number: String(first) }) } as never;
    const list = async () => (await (await (await import("@/app/api/tickets/route")).GET(as("/api/tickets"), at)).json()).tickets as { number: number; updated: number; unread: boolean }[];
    const seen = async () => {
      const row = (await list()).find((t) => t.number === first)!;
      const { rows } = await pool.query(`SELECT updated_at FROM tickets WHERE number = $1`, [first]);
      return { age: Math.round((Date.now() - row.updated) / 86_400_000), unread: row.unread, staffAge: Math.abs(Math.round((Date.now() - rows[0].updated_at.getTime()) / 86_400_000)) };
    };
    const back = () => pool.query(`UPDATE tickets SET updated_at = now() - interval '9 days', status_seen_at = status_seen_at - interval '5 days' WHERE number = $1`, [first]);
    const patch = async (body: object) => {
      const { PATCH } = await import("@/app/api/diwan/tickets/[number]/route");
      const r = new NextRequest(`http://${HOST}/api/diwan/tickets/${first}`, { method: "PATCH", headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", cookie }, body: JSON.stringify(body) });
      expect((await PATCH(r, ctx)).status).toBe(200);
    };
    const reply = async (body: string, internal: boolean) => {
      const { POST } = await import("@/app/api/diwan/tickets/[number]/reply/route");
      expect((await POST(req(`/api/diwan/tickets/${first}/reply`, { body, internal, requestKey: `r-${n}-${body}` }), ctx)).status).toBe(200);
    };
    const order = (await list()).map((t) => t.number);
    const staffId = (await pool.query(`SELECT id FROM staff ORDER BY id DESC LIMIT 1`)).rows[0].id;
    /* old: he sees nothing new, though Diwan's own time moves each time */
    for (const step of [() => reply("note", true), () => patch({ priority: "high" }), () => patch({ assignee: String(staffId) }), /* "new" and "open" are one status to him */ () => patch({ status: "open" })]) {
      await back();
      await step();
      expect(await seen()).toEqual({ age: 9, unread: false, staffAge: 0 });
    }
    /* Diwan's list, newest activity first: the ticket just touched is above the other */
    const { GET } = await import("@/app/api/diwan/tickets/route");
    const diwan = (await (await GET(req(`/api/diwan/tickets?q=daily-${n}`), at)).json()) as { rows?: { number: number }[]; tickets?: { number: number }[] };
    expect((diwan.rows ?? diwan.tickets ?? []).map((t) => t.number)).toEqual([first, other]);
    /* a status he sees otherwise ("waiting for you"), then a reply, move it; the list keeps its order (newest ticket first) */
    await patch({ status: "waiting_merchant" });
    expect((await seen()).age).toBe(0);
    await back();
    expect((await seen()).age).toBe(5);
    await reply("answer", false);
    expect(await seen()).toMatchObject({ age: 0, unread: true });
    expect((await list()).map((t) => t.number)).toEqual(order);
    const { GET: open } = await import("@/app/api/tickets/[number]/route");
    const one = (await (await open(as(`/api/tickets/${first}`), ctx)).json()).ticket;
    expect(Date.now() - one.updated).toBeLessThan(60_000);
  });

  it("the log names a deleted campaign draft that has only an Arabic subject, or no subject", async () => {
    const { DELETE } = await import("@/app/api/diwan/merchant-campaigns/[id]/route");
    for (const [subject, body, name] of [["عرض", "", "عرض"], ["", "أول الكلام", "أول الكلام"]]) {
      const id = String((await pool.query(`INSERT INTO merchant_campaigns (subject_en, subject_ar, heading_en, heading_ar, body_en, body_ar, button_label_en, button_label_ar, button_url, audience) VALUES ('', $1, '', '', '', $2, '', '', '', '{}') RETURNING id`, [subject, body])).rows[0].id);
      const r = new NextRequest(`http://${HOST}/api/diwan/merchant-campaigns/${id}`, { method: "DELETE", headers: { host: HOST, origin: `http://${HOST}`, cookie } });
      expect((await DELETE(r, { params: Promise.resolve({ id }) } as never)).status).toBe(200);
      expect((await pool.query(`SELECT meta FROM audit_log WHERE action = 'merchant_campaign.delete' AND target_id = $1`, [id])).rows[0].meta.title).toBe(name);
    }
  });
});
