/* The setup of a store, one change at a time (server/store/rules/setup.ts), on a real Postgres. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_setup_test npx vitest run server/store/setup.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import type pg from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { REQUEST_KEY } from "@/components/sendChange";
import { cleanProduct, type Product } from "@/components/records";
import { tempId } from "@/components/store/item";
import { addOf } from "@/components/store/products";

vi.mock("../email", async (real) => ({ ...(await real<typeof import("../email")>()), emailOn: () => false }));

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

describe.skipIf(!ok)("the setup of a store on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; cookie: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;
  const SELLS = { name: "Test", pickup: true, pays: ["cash"], done: [true, true, false, false, true, false] };
  const DONE = [true, true, true, true, true, true];
  const PRODUCT = { id: 1, name: "Oud", price: 10, quantity: 20, kind: "standard" };
  const own = (phone: string, more: object = {}) => ({ mode: "own", kind: 1, name: "Sami", phone, city: "", address: "", fee: 2, cities: ["Amman"], ...more });
  const [A, B] = ["+962791234567", "+962781234567"];

  const req = (s: Store | null, path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://${HOST}${path}`, { method, headers: { host: HOST, origin: `http://${HOST}`, cookie: s?.cookie ?? "", "content-type": "application/json", "x-forwarded-for": `10.6.0.${++n % 250}`, ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  async function store(setup: object | null = SELLS, more: Record<string, unknown> = {}): Promise<Store> {
    const k = ++n;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`u${k}@example.test`, `+9626${k}`])).rows[0].id);
    for (const [key, value] of Object.entries({ ...(setup ? { "seen-setup": setup } : {}), ...more })) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await (await import("../shops")).syncShopLocked(id);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, req(null, "/", "GET"), id);
    return { id, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  const live = (setup: object, more: object = {}) => store({ ...setup, done: DONE }, { "seen-storefront": {}, "seen-products": [PRODUCT], ...more });

  const post = async (s: Store, at: string, ops: object[], headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const r = await POST(req(s, `/api/store/change/setup/${at}`, "POST", { do: ops }, headers));
    const { now: _n, versions: _v, ...body } = (await r.json()) as Body;
    return { status: r.status, body: body as Body };
  };
  const set = (was: object, to: object) => ({ op: "set", kind: "setup", id: "main", was, set: to });
  const change = (s: Store, was: object, to: object, headers?: Record<string, string>) => post(s, "main", [set(was, to)], headers);
  const linkOp = (was: string, slug: string) => ({ op: "link", kind: "setup", id: "link", was, slug });
  const link = (s: Store, was: string, slug: string, headers?: Record<string, string>) => post(s, "link", [linkOp(was, slug)], headers);
  const stepOp = (step: number) => ({ op: "step", kind: "setup", id: "main", step });
  const step = (s: Store, k: number, headers?: Record<string, string>) => post(s, "main", [stepOp(k)], headers);
  const put = async (s: Store, values: Record<string, unknown>) => {
    const { PUT } = await import("@/app/api/store/route");
    const r = await PUT(req(s, "/api/store", "PUT", { set: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)])) }));
    return { status: r.status, body: (await r.json()) as Body };
  };
  /* a product of his own, as the Products page adds it */
  const addProduct = async (s: Store) => {
    const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
    const id = tempId();
    const r = await POST(req(s, `/api/store/change/products/${id}`, "POST", { do: [{ op: "add", kind: "products", id, ...addOf(cleanProduct({ id: 1, name: "Oud", price: 5, quantity: 1, kind: "standard", images: [`/media/${"a".repeat(24)}`] }) as Product) }] }));
    return { status: r.status, body: (await r.json()) as Body };
  };
  const text = async (s: Store, key = "seen-setup") => (await import("./values")).savedValue(pool, s.id, key);
  const saved = async (s: Store) => JSON.parse(String(await text(s))) as Body;
  const row = async (s: Store) => (await pool.query(`SELECT * FROM shops WHERE account_id = $1`, [s.id])).rows[0] as Body | undefined;
  const rev = async (s: Store) => Number((await pool.query(`SELECT rev FROM store_rev WHERE account_id = $1`, [s.id])).rows[0]?.rev ?? 0);
  const links = async (s: Store) => (await pool.query(`SELECT meta FROM merchant_log WHERE account_id = $1 AND action = 'store.link'`, [s.id])).rows.length;
  const holds = async (s: Store) => (await pool.query(`SELECT slug FROM slug_holds WHERE account_id = $1`, [s.id])).rows.map((r) => r.slug as string);
  const named = (what: string) => `${what}-${++n}`;

  beforeAll(async () => {
    pool = await (await import("../db")).db();
  }, 60_000);
  beforeEach(() => vi.restoreAllMocks());
  afterAll(() => pool?.end());

  describe("a field", () => {
    it("is kept alone, cleaned, in the shape it always had; the shop's row and its page follow", async () => {
      const slug = named("field");
      const ship = own(A, { courierNote: "Call first", options: [] });
      const s = await live({ ...SELLS, slug, shipping: ship, whatsapp: A }, { "seen-maintenance": { on: false } });
      const before = await saved(s);
      const r = await change(s, { name: "Test" }, { name: "  Zain Shop  " });
      expect(r).toMatchObject({ status: 200, body: { result: "ok", rev: 1, values: { setup: { name: "Zain Shop", slug, delivery: { pickup: true, shipping: { mode: "own", phone: A } } } } } });
      const now = await saved(s);
      expect(now).toMatchObject({ name: "Zain Shop", pickup: true, shipping: { name: "Sami", phone: A, fee: 2, cities: ["Amman"], courierNote: "Call first" }, pays: before.pays, done: DONE, slug, whatsapp: A });
      expect(now).not.toHaveProperty("delivery");
      expect(await row(s)).toMatchObject({ name: "Zain Shop", slug, ship_mode: "own", pickup: true });
      expect(await (await import("../publicStore")).publicStore(slug)).toMatchObject({ setup: { name: "Zain Shop" } });
      expect((await change(s, { color: "#ae72ff" }, { color: "#004956" })).status).toBe(200);
      expect((await saved(s)).color).toBe("#004956");
    });

    it("sent twice with one key, in a row or at once, is done once", async () => {
      const s = await store();
      const key = { [REQUEST_KEY]: named("setup-key-set") };
      const [a, b] = await Promise.all([change(s, { name: "Test" }, { name: "One" }, key), change(s, { name: "Test" }, { name: "One" }, key)]);
      expect(a).toEqual(b);
      await change(s, { name: "One" }, { name: "Two" });
      expect(await change(s, { name: "Test" }, { name: "One" }, key)).toEqual(a);
      expect([(await saved(s)).name, await rev(s)]).toEqual(["Two", 2]);
    });

    it("beside another one is kept with it; the same one twice, one is told what is there", async () => {
      const s = await store();
      expect((await Promise.all([change(s, { name: "Test" }, { name: "One" }), change(s, { phone: "" }, { phone: A })])).map((r) => r.status)).toEqual([200, 200]);
      expect(await saved(s)).toMatchObject({ name: "One", phone: A });
      const two = await Promise.all([change(s, { name: "One" }, { name: "Two" }), change(s, { name: "One" }, { name: "Three" })]);
      expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
      const lost = two.find((r) => r.status === 409)!;
      expect(lost.body).toMatchObject({ result: "changed", kind: "setup", values: { setup: { name: (await saved(s)).name } } });
      /* pickup and the courier are one choice */
      const was = { delivery: { pickup: true, shipping: null } };
      const both = await Promise.all([change(s, was, { delivery: { pickup: false, shipping: null } }), change(s, was, { delivery: { pickup: true, shipping: own(A) } })]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it("a page may not set is refused, wherever it stands", async () => {
      const s = await store();
      for (const [was, to] of [[{ done: SELLS.done }, { done: DONE }], [{ slug: "" }, { slug: "mine-now" }], [{ pickup: true }, { pickup: false }], [{ name: "Test", slug: "" }, { name: "X", slug: "y-y" }]]) expect(await change(s, was, to), JSON.stringify(to)).toEqual({ status: 400, body: { result: "invalid" } });
      await change(s, { delivery: { pickup: true, shipping: null } }, { delivery: { pickup: true, shipping: null, slug: "sneaked-in", done: DONE, name: "Hidden" } });
      expect(await saved(s)).toEqual(SELLS);
      expect(await put(s, { "seen-setup": { ...SELLS, name: "Old way" }, "seen-example": { on: true } })).toEqual({ status: 400, body: { result: "invalid" } });
      expect([(await saved(s)).name, await text(s, "seen-example")]).toEqual(["Test", null]);
    });

    it("with a picture inside is refused; a picture's address that is gone is kept and said", async () => {
      const s = await store();
      const product = (image: string) => ({ product: { kind: "standard", name: "Oud", price: "5", image } });
      expect(await change(s, { product: null }, product("data:image/png;base64,AAAA"))).toEqual({ status: 400, body: { result: "picture" } });
      const gone = "a".repeat(24);
      const r = await change(s, { logo: null }, { logo: `/media/${gone}` });
      expect(r).toMatchObject({ status: 200, body: { values: { setup: { logo: `/media/${gone}` } }, gone: [gone] } });
    });
  });

  describe("the store link", () => {
    it("is his alone, on his row with the setup, and finishes its step", async () => {
      const s = await store();
      const slug = named("mine");
      expect(await link(s, "", slug)).toMatchObject({ status: 200, body: { values: { setup: { slug, done: [true, true, true, false, true, false] } } } });
      expect([(await saved(s)).slug, (await row(s))?.slug, await holds(s)]).toEqual([slug, slug, []]);
      /* the same again: nothing to do */
      expect((await link(s, "", slug)).body.rev).toBe(1);
      expect(await link(s, "", `${slug}-b`)).toMatchObject({ status: 409, body: { result: "changed", values: { setup: { slug } } } });
      await vi.waitFor(async () => expect(await links(s)).toBe(1));
    });

    it("of another store, held for one, reserved or badly written is refused, and nothing changes", async () => {
      const [mine, theirs, left] = [named("mine"), named("theirs"), named("left")];
      const s = await store({ ...SELLS, slug: mine });
      const other = await live({ ...SELLS, slug: left });
      await store({ ...SELLS, slug: theirs });
      expect((await link(other, left, `${left}-new`)).status).toBe(200);
      expect(await link(s, mine, theirs)).toEqual({ status: 409, body: { result: "slug-taken" } });
      expect(await link(s, mine, left)).toEqual({ status: 409, body: { result: "slug-reserved", held: true } });
      for (const slug of ["api", "bastah", "two--dashes"]) expect(await link(s, mine, slug), slug).toEqual({ status: 409, body: { result: "slug-reserved" } });
      for (const slug of ["", "a", "Has-Capitals", "عطور", `${"a".repeat(40)}`]) expect(await link(s, mine, slug), slug).toEqual({ status: 400, body: { result: "invalid" } });
      expect(await post(s, "link", [{ ...linkOp(mine, "fine-link"), more: 1 }])).toEqual({ status: 400, body: { result: "invalid" } });
      expect([(await saved(s)).slug, (await row(s))?.slug, await rev(s)]).toEqual([mine, mine, 0]);
    });

    it("of a live store is held for it when it changes, and it can take it back", async () => {
      const [old, next] = [named("old"), named("next")];
      const s = await live({ ...SELLS, slug: old });
      expect((await link(s, old, next)).status).toBe(200);
      expect(await holds(s)).toEqual([old]);
      expect((await link(s, next, old)).status).toBe(200);
      expect([await holds(s), (await row(s))?.slug]).toEqual([[next], old]);
      /* closed since its setup: no customer has its link */
      const [a, b] = [named("quiet"), named("quiet")];
      const quiet = await store({ ...SELLS, slug: a });
      await link(quiet, a, b);
      expect(await holds(quiet)).toEqual([]);
    });

    it("sent twice with one key, or after its answer was lost, is done once", async () => {
      const s = await store();
      const [slug, later] = [named("twice"), named("twice")];
      const key = { [REQUEST_KEY]: named("setup-key-link") };
      const [a, b] = await Promise.all([link(s, "", slug, key), link(s, "", slug, key)]);
      expect([a.status, a]).toEqual([200, b]);
      await link(s, slug, later);
      expect(await link(s, "", slug, key)).toEqual(a);
      expect([(await saved(s)).slug, await rev(s)]).toEqual([later, 2]);
      await vi.waitFor(async () => expect(await links(s)).toBe(2));
    });

    it("chosen by several at once goes to exactly one, and the others keep what they had", async () => {
      for (let round = 0; round < 6; round++) {
        const slug = named("race");
        const had = [named("had"), "", "", ""];
        const all = await Promise.all([live({ ...SELLS, slug: had[0] }), store(), store(), store()]);
        const got = await Promise.all(all.map((s, i) => link(s, had[i], slug)));
        const rows = await Promise.all(all.map(async (s) => (await row(s))?.slug ?? ""));
        expect(rows.filter((x) => x === slug)).toHaveLength(1);
        for (const [i, r] of got.entries()) {
          expect(r.status === 200).toBe(rows[i] === slug);
          if (r.status !== 200) expect([r.body, rows[i], await holds(all[i])]).toEqual([{ result: "slug-taken" }, had[i], []]);
          expect((await saved(all[i])).slug ?? "").toBe(rows[i]);
        }
      }
    }, 40_000);

    it("beside a new name from another tab: both kept", async () => {
      const s = await store();
      const slug = named("beside");
      expect((await Promise.all([link(s, "", slug), change(s, { name: "Test" }, { name: "Beside" })])).map((r) => r.status)).toEqual([200, 200]);
      expect(await saved(s)).toMatchObject({ name: "Beside", slug });
      expect(await row(s)).toMatchObject({ name: "Beside", slug });
    });

    it("whose change fails after the link was taken leaves neither", async () => {
      const [old, next] = [named("old"), named("next")];
      const s = await live({ ...SELLS, slug: old });
      const values = await import("./values");
      vi.spyOn(values, "bumpRev").mockRejectedValueOnce(new Error("forced"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await link(s, old, next).catch(() => ({ status: 503 }))).status).toBe(503);
      expect([(await saved(s)).slug, (await row(s))?.slug, await holds(s)]).toEqual([old, old, []]);
      /* free for another store all along */
      expect((await link(await store(), "", next)).status).toBe(200);
    });

    it("of 20 stores at once needs one connection each at most", async () => {
      const all = await Promise.all(Array.from({ length: 20 }, () => store()));
      const got = await Promise.all(all.map((s) => link(s, "", named("crowd"))));
      expect(got.every((r) => r.status === 200)).toBe(true);
    }, 30_000);
  });

  describe("a step", () => {
    it("is finished once what it asks for is there, also in the same change", async () => {
      const s = await store({ pays: [] });
      for (const k of [1, 2, 5]) expect(await step(s, k), String(k)).toEqual({ status: 400, body: { result: "invalid" } });
      for (const k of [0, 3, 4, 6, "1"]) expect(await post(s, "main", [{ ...stepOp(1), step: k }]), String(k)).toEqual({ status: 400, body: { result: "invalid" } });
      expect((await change(s, { name: "" }, { name: "Zain" })).body.values.setup.done).toEqual([false, false, false, false, false, false]);
      expect((await step(s, 1)).body.values.setup.done[0]).toBe(true);
      expect((await post(s, "main", [set({ whatsapp: null }, { whatsapp: A }), stepOp(2)])).body.values.setup).toMatchObject({ whatsapp: A, done: [true, true, false, false, false, false] });
      const all = await post(s, "main", [set({ delivery: { pickup: false, shipping: null }, pays: [] }, { delivery: { pickup: true, shipping: null }, pays: ["cash"] }), stepOp(5)]);
      expect(all.body.values.setup).toMatchObject({ pays: ["cash"], done: [true, true, false, false, true, false] });
      /* not both: neither */
      expect((await post(s, "main", [set({ name: "Zain" }, { name: "" }), stepOp(1)])).status).toBe(400);
      expect((await saved(s)).name).toBe("Zain");
    });

    it("sent twice, or after its answer was lost, is done once", async () => {
      const s = await store({ name: "Zain", pays: [] });
      const key = { [REQUEST_KEY]: named("setup-key-step") };
      const [a, b] = await Promise.all([step(s, 1, key), step(s, 1, key)]);
      expect(a).toEqual(b);
      expect(await step(s, 1, key)).toEqual(a);
      expect((await step(s, 1)).body.rev).toBe(1);
    });

    it("of the first product is finished by a product of his own, from the products page or Instagram", async () => {
      const s = await store(SELLS, { "seen-products": [{ ...PRODUCT, deletedAt: Date.now() }] });
      expect((await saved(s)).done[3]).toBe(false);
      const added = await addProduct(s);
      expect(added.status).toBe(200);
      expect((await saved(s)).done[3]).toBe(true);
      expect(await row(s)).toMatchObject({ setup_done: 4 });
      /* deleted later: it stays done */
      const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
      const pid = (added.body as { items: { products: { id: string }[] } }).items.products[0].id;
      expect((await POST(req(s, `/api/store/change/products/${pid}`, "POST", { do: [{ op: "bin", kind: "products", id: pid }] }))).status).toBe(200);
      expect((await saved(s)).done[3]).toBe(true);
      const ig = await store();
      const { importPosts, rememberPosts } = await import("../instagram");
      const id = `1790000${++n}`;
      rememberPosts(ig.id, [{ id, caption: "A candle 5 JD", pictures: [`https://scontent.cdninstagram.com/${id}.png`], permalink: "", type: "IMAGE", at: Date.now() }] as never);
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(new Uint8Array(await sharp({ create: { width: 40 + (n % 50), height: 40, channels: 3, background: "#ae72ff" } }).png().toBuffer()), { headers: { "content-type": "image/png" } }));
      const before = await rev(ig);
      expect((await importPosts(pool, ig.id, "IG-test", [id], { lang: "en", created: () => 100 })).added).toEqual([id]);
      expect([(await saved(ig)).done[3], await rev(ig)]).toEqual([true, before + 1]);
    });

    it("of the design is finished by a design that is kept", async () => {
      const [{ defaultConfig }, { designFrom }, { valueVersion }] = await Promise.all([import("@/components/storefront/config"), import("@/components/storefront/designFrom"), import("../storeVersion")]);
      const design = async (s: Store) => {
        const { POST } = await import("@/app/api/store/change/[kind]/[id]/route");
        const v = await text(s, "seen-storefront");
        const r = await POST(req(s, "/api/store/change/design/main", "POST", { do: [{ op: "publish", kind: "design", id: "main", v: v === null ? "" : valueVersion(v), config: designFrom(defaultConfig) }] }));
        return { status: r.status, body: await r.json() };
      };
      const s = await store({ ...SELLS, slug: named("design"), done: [true, true, true, true, true, false] });
      expect((await design(s)).status).toBe(200);
      expect((await saved(s)).done).toEqual(DONE);
      const no = await store({ ...SELLS, slug: named("design"), done: [true, true, true, true, true, false], pays: [] });
      expect(await design(no)).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["pay"] } });
      expect((await saved(no)).done[5]).toBe(false);
      /* the last two, one after the other */
      const both = await store({ ...SELLS, slug: named("design"), done: [true, true, true, false, true, false] });
      expect((await addProduct(both)).status).toBe(200);
      expect((await design(both)).status).toBe(200);
      expect((await saved(both)).done).toEqual(DONE);
      expect(await row(both)).toMatchObject({ setup_done: 6, published: true, paused: true });
    });
  });

  describe("of a live store", () => {
    it("that would lose its last way to be paid or to deliver is not kept, and says so", async () => {
      const s = await live({ ...SELLS, slug: named("live") });
      expect(await change(s, { pays: ["cash"] }, { pays: [] })).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["pay"], why: { live: true } } });
      expect(await change(s, { delivery: { pickup: true, shipping: null }, name: "Test" }, { delivery: { pickup: false, shipping: null }, name: "New" })).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["delivery"], why: { live: true } } });
      expect([await saved(s), await rev(s)]).toMatchObject([{ name: "Test", pickup: true, pays: ["cash"] }, 0]);
      /* one without a way already still saves the rest */
      const none = await live({ ...SELLS, slug: named("live"), pays: [] });
      expect((await change(none, { name: "Test" }, { name: "Still" })).status).toBe(200);
    });

    it("closed on two pages at once from both sides keeps one way to be paid", async () => {
      for (let i = 0; i < 4; i++) {
        const s = await live({ ...SELLS, slug: named("both"), pays: ["cliq", "cash"] });
        const two = await Promise.all([change(s, { pays: ["cliq", "cash"] }, { pays: ["cliq"] }), change(s, { pays: ["cliq", "cash"] }, { pays: ["cash"] })]);
        expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
        expect((await saved(s)).pays).toHaveLength(1);
      }
    });

    it("gives the waiting proofs to its new courier, kept or held back, and ties an old approval only when kept", async () => {
      const { seal } = await import("../crypto");
      const { courierApprovals } = await import("../courierProof");
      const proof = async (s: Store, status: string, phone: string | null, approved: string | null = null) =>
        (await pool.query(`INSERT INTO documents (account_id, kind, name, status, partner, partner_kind, partner_phone, approved_phone, draft) VALUES ($1, 'courier_proof', 'p.png', $2, $3, 1, $4, $5, false) RETURNING id`, [s.id, status, seal("Sami"), phone === null ? null : seal(phone), approved === null ? null : seal(approved)])).rows[0].id as string;
      const phoneOf = async (id: string) => (await pool.query(`SELECT partner_phone FROM documents WHERE id = $1`, [id])).rows[0].partner_phone as string;
      /* no pickup: only his approved courier delivers */
      const setup = { ...SELLS, pickup: false, shipping: own(A), slug: named("courier") };
      const s = await live(setup);
      const [old, waiting] = [await proof(s, "approved", A), await proof(s, "waiting", A)];
      const was = { delivery: { pickup: false, shipping: (await saved(s)).shipping } };
      const no = await change(s, was, { delivery: { pickup: false, shipping: { ...was.delivery.shipping, phone: B } } });
      expect(no).toMatchObject({ status: 409, body: { result: "not-ready", missing: ["delivery"], why: { live: true } } });
      expect(await phoneOf(waiting)).toBe(B);
      expect((await courierApprovals(pool, s.id)).any).toBe(true);
      /* with pickup as well it is kept */
      expect((await change(s, was, { delivery: { pickup: true, shipping: { ...was.delivery.shipping, phone: B } } })).status).toBe(200);
      const after = await courierApprovals(pool, s.id);
      expect([after.any, [...after.phones]]).toEqual([false, ["791234567"]]);
      expect(await phoneOf(old)).toBe(A);
      expect(await phoneOf(waiting)).toBe(B);
    });
  });

  it("a new account starts with its number and no way to be paid, on its row for Diwan too", async () => {
    const { makeAccount } = await import("../signup");
    const pending = () => ({ id: "0", ref: "s:0", email: `s${++n}@example.test`, name: "Zain", phone: A, email_hash: `h${n}`, phone_hash: `p${n}`, password_hash: "none", name_keys: null, name_keys_v: 0, account_id: null });
    const made = await makeAccount(pending() as never);
    const id = made.result === "ok" ? made.id : "";
    const s = { id, cookie: "" };
    expect(await saved(s)).toMatchObject({ name: "", phone: A, pays: [], done: [false, false, false, false, false, false] });
    expect(await row(s)).toMatchObject({ phone: A, store_pays: "" });
    /* its setup can't be kept: no account is made */
    vi.spyOn(await import("./values"), "putValue").mockRejectedValueOnce(new Error("forced"));
    const lost = pending();
    await expect(makeAccount(lost as never)).rejects.toThrow("forced");
    expect((await pool.query(`SELECT 1 FROM accounts WHERE email_hash = $1`, [lost.email_hash])).rowCount).toBe(0);
  });
});
