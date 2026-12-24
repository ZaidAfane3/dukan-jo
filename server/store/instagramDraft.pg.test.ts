/* The Instagram import's draft (components/store/igDraft.ts, rules/igDraft.ts), on a real Postgres. It writes rows, so it
   runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in
   _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_draft_test npx vitest run server/store/instagramDraft.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REQUEST_KEY } from "@/components/sendChange";
import { DRAFT, draftParts, type DraftItem, type DraftPart } from "@/components/store/igDraft";
import { readKind } from "@/components/store/kinds";

/* the draft is still saved the old way too: here its new way is open */
vi.mock("@/components/store/kinds", async (real) => ({ ...(await real<object>()), SOON: [] }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

describe.skipIf(!ok)("the draft of the Instagram import on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; cookie: string };

  async function store(): Promise<Store> {
    const k = ++n;
    const email = `d${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  async function send(s: Store, part: DraftPart | Record<string, unknown>, key = `draft-test-${++n}`) {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(new NextRequest(`http://${HOST}/api/store/change/igDraft/${DRAFT}`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.9.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), [REQUEST_KEY]: key },
      body: JSON.stringify({ do: [{ op: "draft", kind: "igDraft", id: DRAFT, ...part }] }),
    }));
    return { status: r.status, body: await r.json() };
  }
  const draft = async (s: Store) => readKind("igDraft", await (await import("./values")).savedValue(pool, s.id, "seen-ig-draft"));
  const ids = async (s: Store) => (await draft(s)).map((x) => x.id);
  const post = (k: number, more: Partial<DraftItem> = {}): DraftItem => ({ id: `179${String(k).padStart(14, "0")}`, urls: [`https://scontent.cdninstagram.com/${k}.jpg`], order: [0], type: "IMAGE", name: `Post ${k}`, price: "5", sale: "", quantity: "5", unlimited: false, description: "", categories: [], edited: false, ...more });

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(() => void pool.query(`DELETE FROM platform_settings WHERE key = 'instagram_import'`));
  afterAll(async () => {
    await pool?.query(`DELETE FROM platform_settings WHERE key = 'instagram_import'`);
    /* what goes on after an answer ends first */
    await new Promise((r) => setTimeout(r, 300));
    await pool?.end();
  });

  it("keeps what he changed, lets go what he took out, and all of it when he throws it away", async () => {
    const s = await store();
    expect((await send(s, { put: [post(1), post(2), post(3)] })).status).toBe(200);
    expect(await draft(s)).toEqual([post(1), post(2), post(3)]);
    const key = "draft-twice-key-1";
    const change = { put: [post(2, { name: "Oud", edited: true }), post(4)], out: [post(1).id] };
    const [a, b] = await Promise.all([send(s, change, key), send(s, change, key)]);
    expect(a.status).toBe(200);
    expect(b).toEqual(a);
    expect(await draft(s)).toEqual([post(2, { name: "Oud", edited: true }), post(3), post(4)]);
    /* the same again after more was changed: its first answer, and nothing done */
    await send(s, { out: [post(4).id] });
    expect(await send(s, change, key)).toEqual(a);
    expect(await ids(s)).toEqual([post(2).id, post(3).id]);
    expect((await send(s, { clear: true })).status).toBe(200);
    expect(await draft(s)).toEqual([]);
  });

  it("a post imported meanwhile stays out, whenever its last edit comes", async () => {
    const [s, other] = [await store(), await store()];
    await pool.query(`INSERT INTO instagram_imports (account_id, media_id, product_id) VALUES ($1, $2, 1)`, [s.id, post(1).id]);
    expect((await send(s, { put: [post(1), post(2)] })).status).toBe(200);
    expect(await ids(s)).toEqual([post(2).id]);
    /* only his own imports count */
    await send(other, { put: [post(1), post(2)] });
    expect(await ids(other)).toEqual([post(1).id, post(2).id]);
  });

  it("holds no more posts than Diwan lets an account list, and one with more already can still be changed", async () => {
    const s = await store();
    const most = (k: number) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ('instagram_import', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ on: true, maxPosts: k })]);
    await most(3);
    await send(s, { put: [post(1), post(2), post(3)] });
    expect((await send(s, { put: [post(4)] })).body.result).toBe("full");
    await most(2);
    expect((await send(s, { put: [post(3, { name: "Oud" })] })).status).toBe(200);
    expect(await ids(s)).toHaveLength(3);
  });

  it("a big one goes in parts, each kept by itself; what is no draft is refused", async () => {
    const s = await store();
    const now = Array.from({ length: 150 }, (_, k) => post(k, { description: "و".repeat(1900) }));
    const parts = draftParts([], now);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect((await send(s, p)).status).toBe(200);
    expect(await draft(s)).toEqual(now);
    expect(draftParts(await draft(s), now)).toEqual([]);
    for (const bad of [{}, { put: [] }, { put: [{ ...post(1), id: "x" }] }, { put: [post(1), post(1)] }, { clear: false }, { out: ["1", 2] }, { put: [post(1)], more: 1 }]) expect((await send(s, bad)).status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    expect((await send(s, { put: [post(1, { urls: ["data:image/png;base64,AAAA"] })] })).body.result).toBe("picture");
    expect(await draft(s)).toEqual(now);
  });

  it("sent as he types, it has a limit of its own, and one store's is not another's", async () => {
    const [s, other] = [await store(), await store()];
    const said: number[] = [];
    for (let k = 0; k < 121; k++) said.push((await send(s, {})).status);
    expect([said.slice(0, 120).every((x) => x === 400), said[120]]).toEqual([true, 429]);
    expect((await send(other, { put: [post(1)] })).status).toBe(200);
  }, 60_000);
});
