/* The pictures staff put in the starter template and in Diwan's themes, on a real Postgres: they belong to the platform
   from the moment they are sent, so nothing that happens to a merchant takes them, and no merchant pays for them with
   his room. Runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment, of a database on this computer whose
   name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_media_test npx vitest run server/platformMedia.pg.test.ts */
import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { defaultConfig } from "@/components/storefront/config";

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

describe.skipIf(!ok)("pictures of the platform's designs", () => {
  let pool: import("pg").Pool;
  let staff = "";
  let n = Date.now() % 1_000_000_000;

  const req = (path: string, method: string, cookie: string, body?: BodyInit, type = "application/json") =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": type }, ...(body === undefined ? {} : { body }) });
  const pic = async () => new Uint8Array(await sharp(randomBytes(60 * 60 * 3), { raw: { width: 60, height: 60, channels: 3 } }).png().toBuffer());
  const merchant = async () => {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`m${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, req("/", "GET", ""), id);
    return { id, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  };
  /* what the designer does with a picture on a staff page (components/media.ts) */
  const upload = async (cookie: string, data: Uint8Array, kind = "design") => {
    const { POST } = await import("@/app/api/diwan/media/route");
    const r = await POST(req(`/api/diwan/media?kind=${kind}`, "POST", cookie, data as BodyInit, "image/png"));
    return { status: r.status, ...((await r.json()) as { url?: string; id?: string; result: string }) };
  };
  const saveTemplate = async (media: string) => {
    const { GET, PUT } = await import("@/app/api/diwan/settings/template/route");
    const was = ((await (await GET(req("/api/diwan/settings/template", "GET", staff))).json()) as { version: string }).version;
    const config = { ...defaultConfig, pageBackground: { ...defaultConfig.pageBackground, kind: "image", media } };
    return (await PUT(req("/api/diwan/settings/template", "PUT", staff, JSON.stringify({ config, was })))).status;
  };
  const shown = async (address: string) => {
    const { GET } = await import("@/app/media/[id]/route");
    return (await GET(req(address, "GET", ""), { params: Promise.resolve({ id: address.split("/").pop() ?? "" }) } as never)).status;
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const { rows } = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'S', 'owner', 'none') RETURNING id`, [`s${n}@example.test`]);
    const token = randomBytes(32).toString("base64url");
    await pool.query(`INSERT INTO staff_sessions (token_hash, staff_id, verified, expires_at) VALUES ($1, $2, true, now() + interval '1 hour')`, [createHash("sha256").update(token).digest("hex"), rows[0].id]);
    staff = `bastah-diwan=${token}`;
  }, 60_000);
  afterAll(async () => {
    await pool?.query(`DELETE FROM platform_settings WHERE key = 'starter_template'`);
    await pool?.end();
  });

  it("the merchant signed in here closes his account before the template is saved: its picture is still shown", async () => {
    const m = await merchant();
    const p = await upload(`${m.cookie}; ${staff}`, await pic());
    expect(p.result).toBe("ok");
    await pool.query(`DELETE FROM accounts WHERE id = $1`, [m.id]);
    expect(await saveTemplate(p.url ?? "")).toBe(200);
    expect(await shown(p.url ?? "")).toBe(200);
  });

  it("the designer stays open for days before Save: no store's clean-up takes the picture", async () => {
    const m = await merchant();
    const p = await upload(`${m.cookie}; ${staff}`, await pic());
    await pool.query(`UPDATE media SET created_at = now() - interval '9 days', unused_since = now() - interval '9 days' WHERE id = $1`, [p.id]);
    await (await import("./media")).sweepUnusedMedia(pool, m.id);
    expect(await saveTemplate(p.url ?? "")).toBe(200);
    expect(await shown(p.url ?? "")).toBe(200);
  });

  it("uses none of his room, works when he is full or suspended, and with no merchant signed in", async () => {
    const m = await merchant();
    await pool.query(`INSERT INTO shops (account_id, status) VALUES ($1, 'suspended') ON CONFLICT (account_id) DO UPDATE SET status = 'suspended'`, [m.id]);
    const p = await upload(`${m.cookie}; ${staff}`, await pic());
    expect(p.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM media WHERE account_id = $1`, [m.id])).rowCount).toBe(0);
    expect(await shown(p.url ?? "")).toBe(200);
    expect((await upload(staff, await pic())).status).toBe(200);
  });

  it("the same picture twice is one file; a merchant's own file of it stays his", async () => {
    const m = await merchant();
    const data = await pic();
    const { putMedia } = await import("./media");
    const his = await putMedia(pool, m.id, "design", data);
    const [a, b] = await Promise.all([upload(staff, data), upload(staff, data)]);
    expect(a.id).toBe(b.id);
    expect(his.ok && his.id !== a.id).toBe(true);
    await saveTemplate(a.url ?? "");
    expect((await pool.query(`SELECT account_id FROM media WHERE id = $1`, [his.ok ? his.id : ""])).rows[0].account_id).toBe(m.id);
  });

  it("one never saved in a design goes after a month; one a design ever had, or has now, stays", async () => {
    const { sweepPlatformMedia } = await import("./media");
    await sweepPlatformMedia(pool);
    const [never, fresh, once, again] = [await upload(staff, await pic()), await upload(staff, await pic()), await upload(staff, await pic()), await pic()];
    const resent = await upload(staff, again);
    expect(await saveTemplate(once.url ?? "")).toBe(200);
    expect(await saveTemplate(fresh.url ?? "")).toBe(200);
    await pool.query(`UPDATE media SET created_at = now() - interval '31 days' WHERE id = ANY($1::text[])`, [[never.id, once.id, resent.id]]);
    /* sent once more today: it waits for its design from now */
    expect((await upload(staff, again)).id).toBe(resent.id);
    /* the same picture sent again never makes one that a design had count as never saved */
    expect((await pool.query(`SELECT was_used FROM media WHERE id = $1`, [once.id])).rows[0].was_used).toBe(true);
    expect(await sweepPlatformMedia(pool)).toBeGreaterThanOrEqual(1);
    expect(await Promise.all([never, fresh, once, resent].map((p) => shown(p.url ?? "")))).toEqual([404, 200, 200, 200]);
  });

  it("only staff, and only real pictures", async () => {
    const m = await merchant();
    expect((await upload(m.cookie, await pic())).status).toBe(401);
    expect((await upload(staff, new TextEncoder().encode("<svg/>"))).status).toBe(400);
    expect((await upload(staff, await pic(), "other")).status).toBe(400);
  });
});
