/* What a store at its limit may clear to make room (server/media.ts), and a save that names a picture no longer there
   (app/api/store "gone"), on a real Postgres. Runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment, of a
   database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_unused_test npx vitest run server/mediaUnused.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

describe.skipIf(!ok)("files no page uses", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const req = (method: string, cookie: string, body?: string) => new NextRequest(`http://${HOST}/api/store`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, body });
  const merchant = async () => {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`u${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const res = NextResponse.json({});
    await (await import("./auth")).startSession(res, req("GET", ""), id);
    return { id, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  };
  const pic = async () => new Uint8Array(await sharp(randomBytes(60 * 60 * 3), { raw: { width: 60, height: 60, channels: 3 } }).png().toBuffer());
  const put = async (id: string, data?: Uint8Array) => {
    const r = await (await import("./media")).putMedia(pool, id, "product", data ?? (await pic()));
    if (!r.ok) throw new Error(r.problem);
    return r;
  };
  const save = async (cookie: string, set: Record<string, string>) => (await (await import("@/app/api/store/route")).PUT(req("PUT", cookie, JSON.stringify({ set })))).json() as Promise<{ result: string; gone?: Record<string, string[]> }>;
  const ago = (id: string, hours: number) => pool.query(`UPDATE media SET created_at = now() - make_interval(hours => $2::int), unused_since = CASE WHEN unused_since IS NULL THEN NULL ELSE now() - make_interval(hours => $2::int) END WHERE account_id = $1`, [id, hours]);
  const here = async (id: string) => (await pool.query(`SELECT 1 FROM media WHERE id = $1`, [id])).rowCount === 1;
  const sweep = async (id: string, hours?: number) => (await import("./media")).sweepUnusedMedia(pool, id, hours);

  beforeAll(async () => void (pool = await (await import("./db")).db()), 60_000);
  afterAll(async () => void (await pool?.end()));

  it("a file no saved page named yet keeps the two days at the limit too, then goes", async () => {
    const m = await merchant();
    const p = await put(m.id);
    await sweep(m.id);
    await ago(m.id, 3);
    expect(await sweep(m.id, 1)).toBe(0);
    await ago(m.id, 49);
    expect(await sweep(m.id, 1)).toBe(1);
    expect(await here(p.id)).toBe(false);
  });

  it("one a saved page used and dropped goes after an hour; sent again for a new page, it waits like a new one", async () => {
    const m = await merchant();
    const data = await pic();
    const p = await put(m.id, data);
    expect((await save(m.cookie, { "seen-example-list": JSON.stringify([{ id: 1, name: "A", image: p.url }]) })).result).toBe("ok");
    await pool.query(`DELETE FROM store_data WHERE account_id = $1`, [m.id]);
    await sweep(m.id);
    await ago(m.id, 3);
    expect(await sweep(m.id, 1)).toBe(1);
    const q = await put(m.id, data);
    await save(m.cookie, { "seen-example-list": JSON.stringify([{ id: 1, name: "A", image: q.url }]) });
    expect((await put(m.id, data)).existed).toBe(true);
    expect((await pool.query(`SELECT was_used FROM media WHERE id = $1`, [q.id])).rows[0].was_used).toBe(false);
  });

  it("used from before the column was there: the sweep that finds it used marks it", async () => {
    const m = await merchant();
    const p = await put(m.id);
    await save(m.cookie, { "seen-example-list": JSON.stringify([{ id: 1, name: "A", image: p.url }]) });
    await pool.query(`UPDATE media SET was_used = false WHERE id = $1`, [p.id]);
    await sweep(m.id);
    expect((await pool.query(`SELECT was_used, unused_since FROM media WHERE id = $1`, [p.id])).rows[0]).toEqual({ was_used: true, unused_since: null });
  });

  it("a save naming a picture that is gone says so, once; one that is there says nothing", async () => {
    const m = await merchant();
    const p = await put(m.id);
    const dead = "x".repeat(24);
    const design = (...media: string[]): [string, string] => ["seen-design-draft", JSON.stringify({ pageBackground: { kind: "image", media: media[0] }, more: media.slice(1) })];
    const { mediaGone } = await import("./media");
    const { putValues } = await import("./store/values");
    /* as a change does it: looked at before it is written, in its transaction */
    const change = async (entry: [string, string]) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const gone = await mediaGone(c, m.id, [entry]);
        await putValues(c, m.id, [entry]);
        await c.query("COMMIT");
        return gone;
      } finally {
        c.release();
      }
    };
    expect(await change(design(p.url))).toEqual({});
    expect(await change(design(p.url, `/media/${dead}`))).toEqual({ "seen-design-draft": [dead] });
    expect(await change(design(`/media/${dead}`, p.url))).toEqual({});
  });
});
