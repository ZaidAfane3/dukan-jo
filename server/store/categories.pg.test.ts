/* His categories one change at a time (components/store/categories.ts), with everything that names them, on a real
   Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on
   this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_categories_test npx vitest run server/store/categories.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanProduct, type Product } from "@/components/records";
import { REQUEST_KEY } from "@/components/sendChange";
import { LIST, rowsToSend, withProductCategories, type CategoryRow } from "@/components/store/categories";
import { readKind, type Row } from "@/components/store/kinds";
import { productDiff } from "@/components/store/products";
import type { CategoryItem } from "@/components/storefront/categories";

/* the categories are still saved the old way too: here their new way is open */
vi.mock("@/components/store/kinds", async (real) => ({ ...(await real<object>()), SOON: [] }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the change's own query that starts so, on the connection that keeps its answer: not done, or done with its answer lost
   on the way back */
let stop: { at: string; done: boolean } | null = null;
const keeps = new WeakSet<object>();
const query = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = typeof a[0] === "string" ? a[0] : "";
  if (text.startsWith("INSERT INTO request_answers")) keeps.add(this);
  const mine = !/^(COMMIT|ROLLBACK)/.test(text) || keeps.delete(this);
  if (!stop || !mine || !text.startsWith(stop.at)) return query.apply(this, a);
  const { done } = stop;
  stop = null;
  return Promise.resolve(done ? query.apply(this, a) : null).then(() => Promise.reject(new Error("lost")));
};

describe.skipIf(!ok)("his categories on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; cookie: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;

  async function store(data: Record<string, unknown>): Promise<Store> {
    const k = ++n;
    const email = `k${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    for (const [key, value] of Object.entries(data)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  async function send(s: Store, ops: object | object[], key = `categories-test-${++n}`): Promise<{ status: number; body: Body }> {
    const all = (Array.isArray(ops) ? ops : [ops]).map((o) => ({ kind: "categories", ...(o as Row) })) as Row[];
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(new NextRequest(`http://${HOST}/api/store/change/${String(all[0].kind)}/${encodeURIComponent(String(all[0].id))}`, {
      method: "POST",
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.7.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), [REQUEST_KEY]: key },
      body: JSON.stringify({ do: all }),
    }));
    return { status: r.status, body: (await r.json()) as Body };
  }
  const KEYS = ["seen-categories", "seen-products", "seen-ig-draft"];
  const text = async (s: Store, key: string) => (await import("./values")).savedValue(pool, s.id, key);
  const all = (s: Store) => Promise.all(KEYS.map((k) => text(s, k)));
  const list = async (s: Store) => readKind("categories", await text(s, "seen-categories"));
  const rows = async (s: Store, key = "seen-products") => JSON.parse((await text(s, key)) ?? "[]") as Row[];
  const named = async (s: Store, key = "seen-products") => (await rows(s, key)).map((p) => p.categories);
  const rev = async (s: Store) => (await import("./values")).revNow(pool, s.id);
  /* the window as he sees it: the list with the names only his products have */
  const window = async (s: Store) => withProductCategories(await list(s), await rows(s));
  type Shown = CategoryItem & { gone?: boolean };
  const save = async (s: Store, change: (l: Shown[]) => Shown[], key?: string, start?: CategoryItem[]) => {
    const from = start ?? (await window(s));
    return send(s, { op: "list", id: LIST, rows: rowsToSend(from, change(from.map((c) => ({ ...c })))) }, key);
  };
  const renamed = (id: string, en: string) => (l: Shown[]) => l.map((c) => (c.id === id ? { ...c, en } : c));

  const cat = (id: string, en: string, more: object = {}) => ({ id, ar: "", en, made: true, ...more });
  const product = (id: number, categories: string[], more: object = {}) => ({ id, name: `Product ${id}`, price: 5, images: ["/img/a.jpg"], quantity: 3, kind: "standard", created: 1_700_000_000_000, categories, category: categories[0] ?? "", kept: "as it was", ...more });
  const post = (id: string, categories: string[]) => ({ id, urls: [], order: [], type: "IMAGE", name: "P", price: "", sale: "", quantity: "5", unlimited: false, description: "", categories, edited: false });
  const full = () => ({
    "seen-categories": [cat("a", "Oud"), cat("b", "Musk"), cat("c", "Amber", { main: "a" })],
    "seen-products": [product(1, ["Oud", "Musk"]), product(2, ["Musk"], { deletedAt: 1_700_000_100_000 }), product(3, ["Oud"], { deletedAt: 1_700_000_100_000, removed: Date.now() }), product(4, ["Rose"])],
    "seen-ig-draft": [post("17900000000000001", ["Musk", "Oud"])],
  });

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  afterAll(async () => {
    /* what goes on after an answer ends first */
    await new Promise((r) => setTimeout(r, 300));
    await pool?.end();
  });

  it("a new name goes to everything that has the old one, the bin and what can still come back too, and nothing else of them changes", async () => {
    const s = await store(full());
    const key = "categories-rename-1";
    const start = await window(s);
    expect(start.map((c) => c.id)).toEqual(["a", "b", "c", "n:rose"]);
    const r = await save(s, renamed("a", "Incense"), key, start);
    expect([r.status, r.body.data, r.body.rev]).toEqual([200, { renames: [["oud", "Incense"]] }, 1]);
    expect(Object.keys(r.body.versions).sort()).toEqual(["categories", "igDraft", "products"]);
    expect(await named(s)).toEqual([["Incense", "Musk"], ["Musk"], ["Incense"], ["Rose"]]);
    expect(await named(s, "seen-ig-draft")).toEqual([["Musk", "Incense"]]);
    expect((await rows(s))[2]).toEqual({ ...full()["seen-products"][2], categories: ["Incense"], category: "Incense", removed: expect.any(Number) });
    /* asked again: the same answer, and nothing done */
    const was = await all(s);
    expect(await save(s, renamed("a", "Incense"), key, start)).toEqual(r);
    expect(await all(s)).toEqual(was);
    expect(await rev(s)).toBe(1);
  });

  it("two names swapped, two that become one, one deleted and a new order: all in one", async () => {
    const s = await store(full());
    expect((await save(s, (l) => l.map((c) => (c.id === "a" ? { ...c, en: "Musk" } : c.id === "b" ? { ...c, en: "Oud" } : c)))).status).toBe(200);
    expect(await named(s)).toEqual([["Musk", "Oud"], ["Oud"], ["Musk"], ["Rose"]]);
    /* asked twice at the same moment they are swapped back once, not twice */
    const start = await window(s);
    const back = (l: Shown[]) => l.map((c) => (c.id === "a" ? { ...c, en: "Oud" } : c.id === "b" ? { ...c, en: "Musk" } : c));
    const both = await Promise.all([save(s, back, "categories-swap-1", start), save(s, back, "categories-swap-1", start)]);
    expect(both[0]).toEqual(both[1]);
    expect(await named(s)).toEqual([["Oud", "Musk"], ["Musk"], ["Oud"], ["Rose"]]);
    /* one goes, and the other takes its name */
    expect((await save(s, (l) => [...l.map((c) => (c.id === "a" ? { ...c, gone: true } : c.id === "b" ? { ...c, en: "Oud" } : c))].reverse())).status).toBe(200);
    expect((await named(s)).slice(1)).toEqual([["Oud"], expect.any(Array), ["Rose"]]);
    expect((await list(s)).map((c) => c.en)).toEqual(["Amber", "Oud"]);
    expect((await save(s, (l) => l.map((c) => ({ ...c, gone: true })))).status).toBe(200);
    expect([await list(s), await named(s), await named(s, "seen-ig-draft")]).toEqual([[], [[], [], [], []], [[]]]);
  });

  it("stopped halfway leaves everything as it was, and its answer lost after it was kept is there when asked again", async () => {
    const s = await store(full());
    const start = await window(s);
    const was = await all(s);
    for (const at of ["INSERT INTO request_answers", "INSERT INTO store_rev"]) {
      stop = { at, done: false };
      expect((await save(s, renamed("a", "Incense"), "categories-lost-1", start).catch(() => ({ status: 503 }))).status).toBeGreaterThanOrEqual(500);
      expect([stop, await all(s), await rev(s)]).toEqual([null, was, 0]);
    }
    stop = { at: "COMMIT", done: true };
    expect((await save(s, renamed("a", "Incense"), "categories-lost-1", start).catch(() => ({ status: 503 }))).status).toBeGreaterThanOrEqual(500);
    expect(stop).toBeNull();
    const done = await all(s);
    expect(done).not.toEqual(was);
    expect((await save(s, renamed("a", "Incense"), "categories-lost-1", start)).body).toMatchObject({ result: "ok", rev: 1 });
    expect(await all(s)).toEqual(done);
  });

  it("two windows at once: another one's rename is no conflict, the same one's is, and one made meanwhile stays", async () => {
    const s = await store(full());
    const start = await window(s);
    const two = await Promise.all([save(s, renamed("a", "Incense"), undefined, start), save(s, renamed("a", "Agar"), undefined, start)]);
    expect(two.map((r) => r.body.result).sort()).toEqual(["changed", "ok"]);
    expect((await save(s, renamed("b", "White musk"), undefined, start)).status).toBe(200);
    expect((await send(s, { op: "add", id: "naaaaaaaaa", value: { ar: "", en: "New" } })).status).toBe(200);
    expect((await save(s, renamed("c", "Ambergris"), undefined, start)).status).toBe(200);
    expect((await list(s)).map((c) => c.en).slice(1)).toEqual(["White musk", "Ambergris", "New"]);
    const now = await window(s);
    const say = async (change: (l: Shown[]) => Shown[]) => (await save(s, change, undefined, now)).body.result;
    expect(await say(renamed("b", "Ambergris"))).toBe("twice");
    expect(await say((l) => [...l, ...Array.from({ length: 100 }, (_, i) => cat(`n${String(i).padStart(9, "0")}`, `Many ${i}`) as Shown)])).toBe("full");
    expect((await send(s, { op: "list", id: LIST, rows: [{ id: "naaaaaaaab", set: { ar: "", en: "", main: null } }] as CategoryRow[] })).body.result).toBe("invalid");
  });

  it("a product saved with the old name beside the window's rename keeps no name that is gone", async () => {
    for (let k = 0; k < 6; k++) {
      const s = await store(full());
      const saw = cleanProduct((await rows(s))[3]) as Product;
      const d = productDiff(saw, { ...saw, categories: ["Rose", "Oud"], category: "Rose" });
      const [a, b] = await Promise.all([save(s, renamed("a", "Incense")), send(s, { op: "set", kind: "products", id: "4", ...d })]);
      expect([a.status, b.status]).toEqual([200, 200]);
      const [first, , , last] = await named(s);
      expect(first).toEqual(["Incense", "Musk"]);
      /* his product came after: it names what he saw, a category of its own again */
      expect(a.body.rev < b.body.rev ? ["Rose", "Oud"] : ["Rose", "Incense"]).toEqual(last);
      expect((await window(s)).some((c) => c.en === "Oud")).toBe(a.body.rev < b.body.rev);
    }
  });

  it("the picker's + and x: made once, at the end; it goes only while nothing names it, and comes back", async () => {
    const s = await store({ ...full(), "seen-categories": [cat("a", "Oud"), { id: "u", ar: "", en: "Unused" }, { id: "m", ar: "", en: "Musk" }, { id: "g", ar: "", en: "Gift" }], "seen-ig-draft": [post("17900000000000001", ["Gift"])] });
    const add = { op: "add", id: "naaaaaaaaa", value: { ar: "ورد", en: "Flowers" } };
    const [x, y] = await Promise.all([send(s, add, "categories-add-1"), send(s, add, "categories-add-1")]);
    expect(x).toEqual(y);
    expect(x.body.items.categories).toEqual([{ id: "naaaaaaaaa", at: 4, value: { id: "naaaaaaaaa", ar: "ورد", en: "Flowers" } }]);
    /* its own row is found also once the kept answer is gone */
    expect((await send(s, add)).status).toBe(200);
    expect(await list(s)).toHaveLength(5);
    const there = await send(s, { op: "add", id: "nbbbbbbbbb", value: { ar: "", en: "flowers" } });
    expect([there.status, there.body.data.category.id, (await list(s)).length]).toEqual([200, "naaaaaaaaa", 5]);
    /* made in the window; named by a product; by the import's draft */
    for (const id of ["a", "m", "g"]) expect((await send(s, { op: "remove", id })).body.result, id).toBe("changed");
    /* one only products in the bin name may go */
    const before = await rows(s);
    await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, JSON.stringify([{ ...before[0], categories: [], category: "" }, ...before.slice(1)])]);
    for (const id of ["u", "m"]) expect((await send(s, { op: "remove", id })).status, id).toBe(200);
    expect((await list(s)).map((c) => c.id)).toEqual(["a", "g", "naaaaaaaaa"]);
    expect((await send(s, { op: "restore", id: "u" })).body.items.categories).toMatchObject([{ id: "u", at: 1 }]);
    expect((await list(s)).map((c) => c.id)).toEqual(["a", "u", "g", "naaaaaaaaa"]);
    /* its name was taken since */
    await send(s, { op: "add", id: "nccccccccc", value: { ar: "", en: "Musk" } });
    expect((await send(s, { op: "restore", id: "m" })).body.result).toBe("changed");
  });

  it("one that was taken off is not in his list, and is no main category", async () => {
    const s = await store({ ...full(), "seen-categories": [{ id: "u", ar: "", en: "Unused", removed: Date.now() }, cat("a", "Oud"), cat("b", "Musk", { main: "u" })] });
    expect((await list(s)).map((c) => [c.id, c.main])).toEqual([["a", undefined], ["b", undefined]]);
  });
});
