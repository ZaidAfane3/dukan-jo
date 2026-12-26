/* A courier proof sent again because its answer was lost, and the pictures the clean-up keeps for customers' baskets, on
   a real Postgres. Runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment, of a database on this computer
   whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_proof_test npx vitest run server/proofAgain.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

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
const A = "0791234567";
const B = "0781234567";

describe.skipIf(!ok)("files sent again, files still in use", () => {
  let pool: import("pg").Pool;
  let me = { id: "", cookie: "" };
  let n = Date.now() % 1_000_000_000;

  const req = (path: string, method: string, cookie: string, body?: unknown) =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const pic = async () => await sharp(randomBytes(40 * 40 * 3), { raw: { width: 40, height: 40, channels: 3 } }).png().toBuffer();
  const send = async (file: Buffer, phone = A) => {
    const { POST } = await import("@/app/api/documents/route");
    const r = await POST(req("/api/documents", "POST", me.cookie, { kind: "courier_proof", data: file.toString("base64"), type: "image/png", name: "p.png", partner: "Sami", partnerKind: 1, partnerPhone: phone }));
    const j = (await r.json()) as { result: string; sent?: boolean; document?: { id: string; seq: number; status: string } };
    return { status: r.status, ...j };
  };
  const rows = async () => (await pool.query(`SELECT public_id, draft, removed_at FROM documents WHERE account_id = $1 ORDER BY id`, [me.id])).rows;
  const set = (id: string, change: string) => pool.query(`UPDATE documents SET ${change} WHERE public_id = $1`, [id]);

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);
  beforeEach(async () => {
    const k = ++n;
    const { rows: r } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`d${k}@example.test`, `+9627${k}`]);
    const { startSession } = await import("./auth");
    const res = NextResponse.json({});
    await startSession(res, req("/", "GET", ""), String(r[0].id));
    me = { id: String(r[0].id), cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("the same file again gives back the first draft, with its Undo time started again", async () => {
    const f = await pic();
    const one = await send(f);
    await set(one.document!.id, "created_at = now() - interval '5 minutes', hold_until = now() - interval '3 minutes'");
    const two = await send(f);
    expect(two).toMatchObject({ status: 200, document: { id: one.document!.id, seq: 1 } });
    expect(two.sent).toBeUndefined();
    expect(await rows()).toHaveLength(1);
    expect((await pool.query(`SELECT hold_until > now() AS held FROM documents WHERE account_id = $1`, [me.id])).rows[0].held).toBe(true);
    /* two at the same moment too */
    const g = await pic();
    const both = await Promise.all([send(g), send(g)]);
    expect(both[0].document!.id).toBe(both[1].document!.id);
    /* another file is another proof */
    expect((await send(await pic())).document!.id).not.toBe(one.document!.id);
    expect(await rows()).toHaveLength(3);
  });
  it("already sent, approved or removed: still the first one", async () => {
    const f = await pic();
    const id = (await send(f)).document!.id;
    await set(id, "draft = false, sent_at = now()");
    expect(await send(f)).toMatchObject({ status: 200, sent: true, document: { id } });
    await set(id, "removed_at = now()");
    expect(await send(f)).toMatchObject({ status: 200, document: { id } });
    expect((await rows())[0].removed_at).toBeNull();
    const { seal } = await import("./crypto");
    await pool.query(`UPDATE documents SET status = 'approved', approved_phone = $2 WHERE public_id = $1`, [id, seal(A)]);
    expect(await send(f)).toMatchObject({ status: 200, sent: true, document: { id, status: "approved" } });
    expect(await rows()).toHaveLength(1);
  });
  it("another courier, or a rejected file, is a new proof", async () => {
    const f = await pic();
    const id = (await send(f)).document!.id;
    expect((await send(f, B)).document!.id).not.toBe(id);
    await pool.query(`UPDATE documents SET status = 'rejected', draft = false WHERE account_id = $1`, [me.id]);
    const again = await send(f);
    expect(again.document!.status).toBe("waiting");
    expect(await rows()).toHaveLength(3);
  });
  it("a full list takes its own fifth file again, never a sixth", async () => {
    const files = await Promise.all(Array.from({ length: 5 }, pic));
    const ids: string[] = [];
    for (const f of files) ids.push((await send(f)).document!.id);
    expect(await send(files[4])).toMatchObject({ status: 200, document: { id: ids[4] } });
    expect(await send(await pic())).toMatchObject({ status: 409, result: "too-many" });
    /* one removed, its place taken: it can't come back over the limit */
    await set(ids[0], "removed_at = now()");
    expect((await send(await pic())).status).toBe(200);
    expect(await send(files[0])).toMatchObject({ status: 409, result: "too-many" });
  });

  it("a picture only a customer's basket or a pop-up still shows is not cleared; one nothing shows is", async () => {
    const { putMedia, sweepUnusedMedia } = await import("./media");
    const keep = async () => {
      const r = await putMedia(pool, me.id, "product", new Uint8Array(await pic()));
      if (!r.ok) throw new Error(r.problem);
      return r.id;
    };
    const [basket, popup, none] = [await keep(), await keep(), await keep()];
    await pool.query(`INSERT INTO store_carts (account_id, key_hash, items) VALUES ($1, 'k', $2), ($1, 'k2', $2), ($1, 'k3', '[]')`, [me.id, JSON.stringify([{ id: 1, name: "Oud", qty: 1, price: 5, image: `/media/${basket}` }])]);
    await pool.query(`INSERT INTO popups (title_en, title_ar, image) VALUES ('T', 'T', $1)`, [`https://bastah.co/media/${popup}`]);
    /* long unused, and past the moment an upload is kept for its page */
    await pool.query(`UPDATE media SET created_at = now() - interval '9 days', unused_since = now() - interval '5 days' WHERE account_id = $1`, [me.id]);
    await sweepUnusedMedia(pool, me.id);
    expect((await pool.query(`SELECT id FROM media WHERE account_id = $1`, [me.id])).rows.map((r) => r.id).sort()).toEqual([basket, popup].sort());
    expect(none).toBeTruthy();
  });
  it.runIf(process.env.TIMED === "1")("30 days of baskets are read quickly", async () => {
    await pool.query(
      `INSERT INTO store_carts (account_id, key_hash, items)
       SELECT $1, 'k' || g, (SELECT jsonb_agg(jsonb_build_object('id', x, 'name', repeat('n', 60), 'qty', 1, 'price', 5, 'image', '/media/' || substr(md5((x * g % 500)::text), 1, 24))) FROM generate_series(1, 5) x)
         FROM generate_series(1, 30000) g`,
      [me.id],
    );
    const { sweepUnusedMedia } = await import("./media");
    const t = Date.now();
    await sweepUnusedMedia(pool, me.id);
    console.log("sweep with 30000 baskets:", Date.now() - t, "ms");
  }, 60_000);
});
