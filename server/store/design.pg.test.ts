/* The design, its draft, the pages and the themes, one change at a time (server/store/design.ts), on a real Postgres. It
   writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the environment of a database on this computer
   whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_design_test npx vitest run server/store/design.pg.test.ts */
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { InfoPage } from "@/components/InfoPages";
import { pageChanges } from "@/components/pageChanges";
import { REQUEST_KEY } from "@/components/sendChange";
import { pageDiff, type DesignOp, type ThemesValue } from "@/components/store/design";
import type { Kind } from "@/components/store/kinds";
import { defaultConfig, type StorefrontConfig } from "@/components/storefront/config";
import { designFrom } from "@/components/storefront/designFrom";
import { lookOf, type CustomTheme } from "@/components/themes";
import { valueVersion } from "../storeVersion";

/* Every kind goes one change at a time here, also those whose pages still save the old way (SOON). The setup is one of
   the values a design's Save writes: a kind of its own step. */
vi.mock("@/components/store/kinds", async (real) => {
  const kinds = await real<typeof import("@/components/store/kinds")>();
  const { cleanSetup } = await import("@/components/safeAccount");
  const all = kinds.KINDS as unknown as Record<string, object>;
  all.setup ??= { key: "seen-setup", fields: [], read: (v: unknown) => cleanSetup(v ?? {}), write: JSON.stringify };
  (kinds.SOON as Kind[]).length = 0;
  return kinds;
});

const url = process.env.DATABASE_URL ?? "";
const ok = process.env.LOCAL_PG === "1" && /@(127\.0\.0\.1|localhost)(:\d+)?\/\w*_test$/.test(url);
const HOST = "localhost:3999";

/* the next query whose words match fails; `lose`: it is done, but its answer is lost on the way back */
let fail: RegExp | null = null;
let lose: RegExp | null = null;
const send = pg.Client.prototype.query as (...a: unknown[]) => unknown;
(pg.Client.prototype as { query: unknown }).query = function (this: pg.Client, ...a: unknown[]) {
  const text = String(typeof a[0] === "string" ? a[0] : ((a[0] as { text?: string })?.text ?? ""));
  if (lose?.test(text)) {
    lose = null;
    return (send.apply(this, a) as Promise<unknown>).then(() => Promise.reject(new Error("lost")));
  }
  if (!fail?.test(text)) return send.apply(this, a);
  fail = null;
  const done = a[a.length - 1];
  const e = new Error("forced");
  if (typeof done === "function") return void (done as (e: unknown) => void)(e);
  return Promise.reject(e);
};

/* ---------------- what the pages send ---------------- */

const design = (name: string, more: Record<string, unknown> = {}): StorefrontConfig =>
  designFrom({ ...defaultConfig, footer: { ...defaultConfig.footer, whatsapp: "+962791234567" }, sections: [{ id: "faq-1", type: "faq", visible: true, settings: { title: { en: name, ar: name }, items: [] } }], ...more });
const nameOf = (c: { sections: unknown[] } | null | undefined) => c && (c.sections[0] as { settings: { title: { en: string } } }).settings.title.en;
const look = (name: string) => lookOf(design(name));
const page = (id: number, name: string, more: Partial<InfoPage> = {}): InfoPage => ({ id, type: 0, published: true, footer: false, title: { en: name, ar: name }, content: { en: `${name} text`, ar: `${name} text` }, created: 5, ...more });
const made = ({ id: _id, created: _created, ...value }: InfoPage) => value;
const mine = (id: string, name: string, from?: string, copyOf?: string): CustomTheme => ({ id, name, at: 1, look: look(name), ...(from ? { from } : {}), ...(copyOf ? { copyOf } : {}) });
const themesNow = (o: Partial<ThemesValue> = {}): ThemesValue => ({ owned: [], custom: [], active: "", names: {}, ...o });
const SETUP = { name: "Olive", description: "", color: "#112233", phone: "+962791234567", whatsapp: "", done: [true, true, true, true, true, false], pickup: true, pays: { cash: true } };
const ONCE = (n: number) => ({ [REQUEST_KEY]: `design-test-key-${n}` });
const media = (id: string) => `/media/${id}`;

describe.skipIf(!ok)("the design, its draft, its pages and its themes on a local Postgres", () => {
  let pool: pg.Pool;
  let n = Date.now() % 1_000_000_000;
  type Store = { id: string; email: string; cookie: string };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Body = Record<string, any>;
  type Answer = { status: number; body: Body };

  /* a store with these saved values: not live yet, its setup done but for the design */
  async function store(data: Record<string, unknown> = {}): Promise<Store> {
    const k = ++n;
    const email = `d${k}@example.test`;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [email, `+9627${k}`])).rows[0].id);
    for (const [key, value] of Object.entries({ "seen-setup": { ...SETUP, slug: `ds-${k}` }, ...data })) if (value !== undefined) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    await (await import("../shops")).syncShopLocked(id);
    const res = NextResponse.json({});
    await (await import("../auth")).startSession(res, new NextRequest(`http://${HOST}/`), id);
    return { id, email, cookie: res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ") };
  }
  /* one that is live and open, its pages saved */
  const live = (data: Record<string, unknown> = {}) => store({ "seen-storefront": design("live"), "seen-pages": [], ...data });
  const req = (s: Store, path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(`http://${HOST}${path}`, {
      method,
      headers: { host: HOST, origin: `http://${HOST}`, cookie: s.cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++n % 250}`, "X-Dukkan-Account": encodeURIComponent(s.email), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const post = async (s: Store, op: object, headers: Record<string, string> = {}): Promise<Answer> => {
    const { kind, id } = op as { kind: string; id: string };
    const r = await (await import("@/app/api/store/change/[kind]/[id]/route")).POST(req(s, `/api/store/change/${kind}/${id}`, "POST", { do: [op] }, headers));
    return { status: r.status, body: await r.json() };
  };
  const kinds = async (s: Store, of = "design,draft,pages,themes,pause") => (await (await (await import("@/app/api/store/kinds/route")).GET(req(s, `/api/store/kinds?of=${of}`, "GET"))).json()) as Body;
  const put = async (s: Store, set: Record<string, unknown>) => {
    const r = await (await import("@/app/api/store/route")).PUT(req(s, "/api/store", "PUT", { set: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, JSON.stringify(v)])) }));
    return { status: r.status, body: (await r.json()) as Body };
  };
  const text = async (s: Store, key: string) => (await import("./values")).savedValue(pool, s.id, key);
  const kept = async (s: Store, key: string) => JSON.parse((await text(s, key)) ?? "null") as Body;
  const v = async (s: Store, key: "seen-storefront" | "seen-design-draft" | "seen-themes") => ((x) => (x === null ? "" : valueVersion(x)))(await text(s, key));
  /* everything the store has, its row and its number, to see that nothing changed */
  const whole = async (s: Store) => {
    const { savedAtRev } = await import("./read");
    const keys = (await pool.query(`SELECT key FROM store_data WHERE account_id = $1`, [s.id])).rows.map((r) => r.key as string);
    const { values, rev } = await savedAtRev(pool, s.id, keys);
    const shop = (await pool.query(`SELECT slug, published, paused, theme_id FROM shops WHERE account_id = $1`, [s.id])).rows[0];
    return { values: Object.fromEntries(values), rev, shop };
  };
  /** Refused, and nothing is changed */
  async function refused(s: Store, op: object, status: number, body: Body) {
    const before = await whole(s);
    const r = await post(s, op);
    expect(r).toMatchObject({ status, body });
    expect(await whole(s)).toEqual(before);
    return r;
  }
  /** Done; and sent again with no key to know it by, nothing is left to do */
  async function did(s: Store, op: object) {
    const r = await post(s, op);
    expect(r.body).toMatchObject({ result: "ok" });
    const after = await whole(s);
    expect((await post(s, op)).body, "sent again").toMatchObject({ result: "ok", rev: r.body.rev });
    expect(await whole(s)).toEqual(after);
    return r.body;
  }
  const publish = async (s: Store, o: Partial<Extract<DesignOp, { op: "publish" }>> = {}): Promise<DesignOp> => ({ op: "publish", kind: "design", id: "main", v: (await v(s, "seen-storefront")) || (await v(s, "seen-design-draft")), config: design("next"), ...o });
  const work = async (s: Store, config: StorefrontConfig, more: object = {}) => ({ op: "work", kind: "draft", id: "work", v: await v(s, "seen-design-draft"), on: await v(s, "seen-storefront"), body: { config }, ...more });
  const buy = (s: Store, theme: string, price = 39) => pool.query(`INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, $2, $3)`, [s.id, theme, price]);
  const diwan = (key: string, value: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, JSON.stringify(value)]);

  beforeAll(async () => void (pool = await (await import("../db")).db()), 90_000);
  beforeEach(async () => {
    fail = lose = null;
    await pool.query(`DELETE FROM platform_settings WHERE key IN ('setup_auto_open', 'info_pages')`);
  });
  afterAll(() => pool?.end());

  describe("publish", () => {
    /* a first Save with everything a Save can hold */
    const everything = async (s: Store) =>
      publish(s, { identity: { was: { name: "Olive", color: "#112233" }, set: { name: "Olive & Co", color: "#445566" } }, pages: pageChanges([page(50, "about", { address: "about" })], []), theme: "mada" });
    const waiting = { "seen-design-draft": { kept: { config: design("kept") }, work: { config: design("work") }, language: null } };

    it("his first one, in one: the design, his name, his pages, the theme, the draft gone, the last step done, the store closed until he opens it", async () => {
      const s = await store(waiting);
      const r = await did(s, await everything(s));
      expect(r.rev).toBe(1);
      expect(nameOf((await kept(s, "seen-storefront")) as StorefrontConfig)).toBe("next");
      expect(await kept(s, "seen-setup")).toMatchObject({ name: "Olive & Co", color: "#445566", whatsapp: "+962791234567", phone: SETUP.phone, pickup: true, done: [true, true, true, true, true, true] });
      expect((await kept(s, "seen-pages")).map((p: InfoPage) => [p.id, p.address])).toEqual([[50, "about"]]);
      expect((await kept(s, "seen-themes")).active).toBe("mada");
      expect(await kept(s, "seen-design-draft")).toEqual({ kept: null, work: null, language: null });
      expect((await kinds(s, "pause")).values.pause).toEqual({ on: true, ready: true });
      expect((await whole(s)).shop).toMatchObject({ published: true, paused: true, theme_id: "mada" });
      /* each kind it wrote is named with what it was before and is now */
      for (const k of ["design", "draft", "pages", "themes", "pause"]) expect(r.versions[k].from, k).not.toBe(r.versions[k].to);
      expect(r.versions.design).toEqual({ from: "", to: await v(s, "seen-storefront") });
    });

    it("Diwan opens the store by itself: it is open, and a later Save never closes it", async () => {
      await diwan("setup_auto_open", { on: true });
      const s = await store();
      await did(s, await publish(s));
      expect((await whole(s)).shop).toMatchObject({ published: true, paused: false });
      await diwan("setup_auto_open", { on: false });
      await did(s, await publish(s, { config: design("later") }));
      expect((await whole(s)).shop).toMatchObject({ published: true, paused: false });
    });

    it("of a store that can't sell yet: refused with what is missing, and nothing of it is kept", async () => {
      const s = await store({ ...waiting, "seen-setup": { ...SETUP, pickup: false } });
      const r = await refused(s, await everything(s), 409, { result: "not-ready", missing: ["delivery"] });
      expect(r.body.why).toBeTruthy();
      const steps = await store({ "seen-setup": { ...SETUP, done: [true, true, false, true, true, false] } });
      await refused(steps, await publish(steps), 409, { result: "not-ready", missing: ["setup"] });
    });

    it("sent twice with one key, one after the other or both at once, is done once", async () => {
      const s = await store();
      const op = await everything(s);
      const [a, b] = await Promise.all([post(s, op, ONCE(1)), post(s, op, ONCE(1))]);
      expect(a.status).toBe(200);
      expect(b).toEqual(a);
      await did(s, await publish(s, { config: design("later") }));
      expect(await post(s, op, ONCE(1))).toEqual(a);
      expect(nameOf((await kept(s, "seen-storefront")) as StorefrontConfig)).toBe("later");
    });

    it("whose answer got lost is answered when it is asked again; the server stopped before the end: nothing was kept", async () => {
      const s = await store(waiting);
      const op = await everything(s);
      const before = await whole(s);
      for (const at of [/INSERT INTO store_data/, /INSERT INTO store_rev/, /INSERT INTO request_answers/, /^COMMIT/]) {
        fail = at;
        expect((await post(s, op, ONCE(2)).catch(() => ({ status: 500 }))).status).toBeGreaterThanOrEqual(500);
        expect(fail).toBeNull();
        expect(await whole(s)).toEqual(before);
      }
      lose = /^COMMIT/;
      expect((await post(s, op, ONCE(2))).status).toBe(503);
      expect(await post(s, op, ONCE(2))).toMatchObject({ status: 200, body: { result: "ok", rev: 1 } });
      expect(nameOf((await kept(s, "seen-storefront")) as StorefrontConfig)).toBe("next");
    });

    it("over a design saved elsewhere: refused with the one that is there; two at once: one is kept", async () => {
      const s = await live();
      const first = await v(s, "seen-storefront");
      const both = await Promise.all(["a", "b"].map(async (x) => post(s, await publish(s, { v: first, config: design(x) }))));
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      const no = both.find((r) => r.status === 409) as Answer;
      const won = (await kept(s, "seen-storefront")) as StorefrontConfig;
      expect(no.body).toMatchObject({ result: "changed", kind: "design", kinds: ["design"], versions: { design: { to: await v(s, "seen-storefront") } } });
      expect(nameOf(no.body.values.design.config)).toBe(nameOf(won));
      /* "Save mine over it" */
      await did(s, await publish(s, { v: no.body.versions.design.to, config: design("mine") }));
    });

    it("a store with no colour and no phone of its own can still save", async () => {
      const s = await store({ "seen-setup": { name: "Olive", done: SETUP.done, pickup: true, pays: { cash: true } } });
      await did(s, await publish(s));
      expect((await kept(s, "seen-setup")).whatsapp).toBe("+962791234567");
    });

    it("beside a delivery change that takes away the last way to sell, whichever comes first: never live with no way to sell", async () => {
      for (let i = 0; i < 4; i++) {
        const s = await store();
        const setup = await kept(s, "seen-setup");
        const [a] = await Promise.all([post(s, await publish(s)), put(s, { "seen-setup": { ...setup, pickup: false } })]);
        const now = await whole(s);
        /* closed until he opens it, which asks again whether it can sell */
        if (a.status === 200) expect(now.shop.paused).toBe(true);
        else expect(a.body).toMatchObject({ result: "not-ready", missing: ["delivery"] });
        expect(now.shop.published).toBe(a.status === 200);
      }
    });

    it("beside the pause, a page saved on the Info pages and his unsaved work: all of them stay, and no draft is left", async () => {
      const A = page(1, "a", { created: 5 });
      const s = await live({ "seen-pages": [A], "seen-design-draft": { kept: null, work: { config: design("work") }, language: null } });
      const late = await work(s, design("late"));
      const rs = await Promise.all([
        post(s, await publish(s, { pages: pageChanges([{ ...A, title: { en: "his", ar: "a" } }], [A]) })),
        post(s, { op: "set", kind: "pause", id: "main", was: { on: false }, set: { on: true } }),
        post(s, { op: "set", kind: "pages", id: "1", ...pageDiff(A, { ...A, title: { en: "a", ar: "elsewhere" } }) }),
        post(s, late),
      ]);
      expect(rs.slice(0, 3).map((r) => r.status)).toEqual([200, 200, 200]);
      expect((await kept(s, "seen-pages"))[0].title).toEqual({ en: "his", ar: "elsewhere" });
      expect((await whole(s)).shop.paused).toBe(true);
      /* the work came first and went with it, or came after and met a newer draft */
      expect([200, 409]).toContain(rs[3].status);
      expect((await kept(s, "seen-design-draft")).work).toBeNull();
    });

    it("what the server puts right is said and saved so, and sent again it is no change", async () => {
      const s = await live();
      await pool.query(`UPDATE shops SET plan = 'basic' WHERE account_id = $1`, [s.id]);
      const dark = { ...design("dark"), theme: { ...defaultConfig.theme, background: "#000000", text: "#ffffff" }, pageBackground: { ...defaultConfig.pageBackground, kind: "video", media: media("a".repeat(24)), veil: 10 } } as StorefrontConfig;
      const r = await did(s, await publish(s, { config: dark }));
      const now = await kept(s, "seen-storefront");
      /* a light page is what every design is read as (designFrom): only the video is news to the page */
      expect(r.data).toEqual({ held: { backgroundVideo: true }, fixed: { pageBackground: now.pageBackground } });
      expect([now.pageBackground.kind, now.theme.background]).toEqual([design("live").pageBackground.kind, defaultConfig.theme.background]);
      await pool.query(`UPDATE shops SET plan = 'growth' WHERE account_id = $1`, [s.id]);
      const video = await did(s, await publish(s, { config: { ...dark, theme: defaultConfig.theme, pageBackground: { ...dark.pageBackground, veil: 70 } } }));
      expect(video.data).toBeUndefined();
      expect((await kept(s, "seen-storefront")).pageBackground.kind).toBe("video");
    });

    it("too long, a picture inside it or a file only his browser has: refused, and nothing is kept", async () => {
      const long = (id: number) => page(id, "x", { content: { en: "x".repeat(9_900), ar: "ض".repeat(9_900) } });
      const s = await live({ "seen-pages": Array.from({ length: 150 }, (_, i) => long(1000 + i)) });
      const pages = pageChanges([long(50), long(51), long(52)], []);
      await refused(s, await publish(s, { pages, theme: "mada", identity: { was: { name: "Olive" }, set: { name: "New" } } }), 413, { result: "too-big", key: "seen-pages" });
      const background = (at: string) => design("next", { pageBackground: { ...defaultConfig.pageBackground, kind: "image", media: at } });
      await refused(s, { ...(await publish(s)), config: { ...design("next"), pageBackground: { kind: "image", media: "data:image/png;base64,AAAA" } } }, 400, { result: "picture" });
      await refused(s, { ...(await publish(s)), config: { ...background(""), pageBackground: { ...defaultConfig.pageBackground, kind: "image", media: "bg-abc123" } } }, 400, { result: "picture" });
    }, 30_000);
  });

  describe("a paid theme he did not buy", () => {
    const NOT = { result: "theme-not-bought", theme: "lamma" };

    it("is never put on the store, by any of the ways, whatever the page says he owns; bought a moment ago, it is", async () => {
      const claims = themesNow({ owned: [{ id: "lamma", at: 1, paid: 39 }], custom: [mine("mine-copy1234", "Copy", "lamma")] });
      const s = await live({ "seen-themes": claims });
      const d = await v(s, "seen-storefront");
      const t = await v(s, "seen-themes");
      const ways: object[] = [
        await publish(s, { theme: "lamma" }),
        await publish(s, { theme: "mine-copy1234" }),
        { op: "use", kind: "themes", id: "lamma", v: d, config: design("lamma") },
        { op: "use", kind: "themes", id: "mine-copy1234", v: d, config: design("lamma") },
        { op: "customize", kind: "themes", id: "lamma", v: d, copy: { id: "mine-new12345", name: "L", look: look("l") }, config: design("lamma") },
        { op: "putBack", kind: "themes", id: "undo", v: { themes: t, design: d }, to: { themes: { ...claims, active: "lamma" }, design: { config: design("lamma") } } },
      ];
      for (const op of ways) await refused(s, op, 409, NOT);
      const draft = await store({ "seen-themes": claims });
      const at = await v(draft, "seen-design-draft");
      await refused(draft, { op: "keep", kind: "draft", id: "kept", v: at, body: { config: design("k") }, theme: "lamma" }, 409, NOT);
      await refused(draft, { op: "use", kind: "themes", id: "lamma", v: at, config: design("lamma") }, 409, NOT);
      /* what he says he owns is not what the pages get back */
      expect((await kinds(s, "themes")).values.themes.owned).toEqual([]);

      await buy(s, "lamma");
      await did(s, ways[2]);
      expect((await kinds(s, "themes")).values.themes).toMatchObject({ active: "lamma", owned: [{ id: "lamma", paid: 39 }] });
      expect((await kept(s, "seen-themes")).owned).toEqual([]);
    });

    it("already in use: his Save is refused, and taken off it keeps his design as his copy; bought since, it stays on", async () => {
      const s = await live({ "seen-themes": themesNow({ active: "lamma" }) });
      const on = await publish(s);
      await refused(s, on, 409, NOT);
      const leave = { op: "leave", kind: "themes", id: "lamma", v: await v(s, "seen-storefront"), copy: { id: "mine-new12345", name: "Lamma (my copy)", look: look("live") }, config: design("default") };
      await buy(s, "lamma");
      await refused(s, leave, 409, { result: "changed", kind: "themes" });
      await pool.query(`DELETE FROM theme_purchases WHERE account_id = $1`, [s.id]);
      await did(s, leave);
      const t = await kept(s, "seen-themes");
      expect([t.active, t.custom[0].from, nameOf(t.custom[0].look), nameOf((await kept(s, "seen-storefront")) as StorefrontConfig)]).toEqual(["dukkan", "lamma", "live", "default"]);
    });

    it("its looks leave a design, and a theme he keeps too", async () => {
      const s = await live();
      const paid = design("paid", { sections: [{ id: "bn-1", type: "banners", visible: true, settings: { items: [{ variant: "card", image: "", title: { en: "a", ar: "a" }, text: { en: "", ar: "" }, button: { en: "", ar: "" }, link: "" }] } }] });
      const variant = (c: Body) => c.sections[0].settings.items[0].variant;
      const r = await did(s, await publish(s, { config: paid }));
      expect(Object.keys(r.data.fixed)).toEqual(["sections"]);
      expect(variant(await kept(s, "seen-storefront"))).toBe("photo");
      await did(s, { op: "add", kind: "themes", id: "mine-paid1234", name: "Paid", look: lookOf(paid) });
      expect(variant((await kept(s, "seen-themes")).custom[0].look)).toBe("photo");
    });
  });

  describe("the pages", () => {
    const LONG_AGO = "2026-06-01";
    /* live since before policies started empty, never saved its pages: its customers see Bastah's three policies */
    const old = async () => {
      const s = await live({ "seen-pages": undefined });
      await pool.query(`UPDATE shops SET published_at = $2, created_at = $2 WHERE account_id = $1`, [s.id, LONG_AGO]);
      return s;
    };
    const ids = async (s: Store) => ((await kept(s, "seen-pages")) as InfoPage[])?.map((p) => p.id);

    it("a live store's policies stay as its customers see them, written with the change itself", async () => {
      const s = await old();
      expect(await text(s, "seen-pages")).toBeNull();
      const shown = (await kinds(s, "pages")).values.pages;
      expect([shown.saved, shown.list.map((p: InfoPage) => p.id)]).toEqual([false, [1, 2, 3]]);
      const r = await did(s, await publish(s));
      expect(await ids(s)).toEqual([1, 2, 3]);
      expect(await kept(s, "seen-pages")).toEqual(shown.list);
      expect(r.versions.pages.from).toBe("");
      /* also by a theme, and never lost by a page of his own, a deleted one or a change of their order */
      const theme = await old();
      await did(theme, { op: "use", kind: "themes", id: "mada", v: await v(theme, "seen-storefront"), config: design("mada") });
      expect(await ids(theme)).toEqual([1, 2, 3]);
      const add = await old();
      await did(add, { op: "add", kind: "pages", id: "50", value: made(page(50, "about")) });
      expect(await ids(add)).toEqual([50, 1, 2, 3]);
      const his = await old();
      await did(his, await publish(his, { pages: pageChanges([page(51, "new")], []) }));
      expect(await ids(his)).toEqual([51, 1, 2, 3]);
      const less = await old();
      await did(less, { op: "remove", kind: "pages", id: "2" });
      expect(await ids(less)).toEqual([1, 3]);
    });

    it("more such stores at once than there are connections: each change goes on with its own", async () => {
      const stores = await Promise.all(Array.from({ length: 12 }, old));
      const ops = await Promise.all(stores.map(async (s) => ({ op: "use", kind: "themes", id: "mada", v: await v(s, "seen-storefront"), config: design("mada") })));
      expect((await Promise.all(stores.map((s, i) => post(s, ops[i]).catch(() => ({ status: 500 }))))).map((r) => r.status)).toEqual(stores.map(() => 200));
    });

    it("a first design keeps the pages as he had them: none, in the same transaction", async () => {
      const s = await store();
      expect((await kinds(s, "pages")).values.pages).toEqual({ list: [], saved: false });
      const op = await publish(s);
      fail = /INSERT INTO store_rev/;
      await post(s, op).catch(() => null);
      expect(await text(s, "seen-pages")).toBeNull();
      await did(s, op);
      expect(await text(s, "seen-pages")).toBe("[]");
      expect((await kinds(s, "pages")).values.pages).toEqual({ list: [], saved: true });
    });

    it("two parts of one page changed at once both stay; the same part is changed once", async () => {
      const A = page(7, "a", { address: "about" });
      const s = await live({ "seen-pages": [A] });
      const set = (now: Partial<InfoPage>) => post(s, { op: "set", kind: "pages", id: "7", ...pageDiff(A, { ...A, ...now }) });
      const two = await Promise.all([set({ title: { en: "en", ar: "a" } }), set({ title: { en: "a", ar: "ar" } }), set({ footer: true })]);
      expect(two.map((r) => r.status)).toEqual([200, 200, 200]);
      expect((await kept(s, "seen-pages"))[0]).toMatchObject({ title: { en: "en", ar: "ar" }, footer: true });
      const race = await Promise.all(["x", "y", "z"].map((x) => set({ content: { en: x, ar: "a text" } })));
      expect(race.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      const no = race.find((r) => r.status === 409) as Answer;
      expect(no.body).toMatchObject({ result: "changed", kind: "pages", values: { pages: { saved: true, list: [{ id: 7 }] } } });
      /* a new address keeps the old one leading to it */
      await did(s, { op: "set", kind: "pages", id: "7", was: { address: "about" }, set: { address: "our-story" } });
      expect((await kept(s, "seen-pages"))[0]).toMatchObject({ address: "our-story", was: ["about"] });
    });

    it("made, moved and deleted, each at once with another; an address is one page's", async () => {
      const s = await live({ "seen-pages": [page(1001, "a"), page(1002, "b"), page(1003, "c")] });
      const rs = await Promise.all([
        post(s, { op: "order", kind: "pages", id: "order", was: [1001, 1002, 1003], set: [1003, 1001, 1002] }),
        post(s, { op: "add", kind: "pages", id: "1050", value: made(page(1050, "new", { address: "new-one" })) }),
      ]);
      expect(rs.map((r) => r.status)).toEqual([200, 200]);
      expect(await ids(s)).toEqual([1050, 1003, 1001, 1002]);
      expect((await kept(s, "seen-pages"))[0].created).toBeGreaterThan(1_700_000_000_000);
      const both = await Promise.all([1060, 1061].map((id) => post(s, { op: "add", kind: "pages", id: String(id), value: made(page(id, "x", { address: "same" })) })));
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((both.find((r) => r.status === 409) as Answer).body.result).toBe("address");
      await did(s, { op: "remove", kind: "pages", id: "1003" });
      expect(await ids(s)).not.toContain(1003);
    });

    it("what Diwan switched off can't be added and is not lost; the page reads them again", async () => {
      const rich = { en: { blocks: [{ type: "p", text: [{ t: "hi" }] }] } };
      const A = page(7, "a", { pol: true });
      const s = await live({ "seen-pages": [A] });
      await diwan("info_pages", { rich: false, auto: false, ownPolicies: false });
      const r = await post(s, { op: "add", kind: "pages", id: "60", value: { ...made(page(60, "policy")), pol: true, rich } });
      expect(r.body).toMatchObject({ result: "ok", data: { fixed: null } });
      const [added, stays] = (await kept(s, "seen-pages")) as (InfoPage & { pol?: true })[];
      expect([added.pol, added.rich, stays.pol]).toEqual([undefined, undefined, true]);
      expect((await did(s, { op: "set", kind: "pages", id: "7", ...pageDiff(A, { ...A, footer: true }) })).data).toBeUndefined();
    });
  });

  describe("the themes, each with its Undo", () => {
    const COPY = "mine-copy1234";
    const HIS = "mine-his12345";
    const NEW = "mine-new12345";
    const data = () => ({ "seen-themes": themesNow({ custom: [mine(COPY, "Mada copy", "mada"), mine(HIS, "His")], active: HIS, names: { mada: "My mada" } }) });
    /* what each one sends, on a store whose design (or draft) has the version `at` */
    const OPS: [string, (at: string) => object][] = [
      ["use", (at) => ({ op: "use", kind: "themes", id: "mada", v: at, config: design("mada") })],
      ["customize", (at) => ({ op: "customize", kind: "themes", id: "dukkan", v: at, copy: { id: NEW, name: "Copy", look: look("copy") }, config: design("copy") })],
      ["rename", () => ({ op: "rename", kind: "themes", id: HIS, was: "His", set: "Hers" })],
      ["reset", (at) => ({ op: "reset", kind: "themes", id: COPY, v: at, look: look("reset") })],
      ["remove", (at) => ({ op: "remove", kind: "themes", id: HIS, v: at, config: design("default") })],
      ["add", () => ({ op: "add", kind: "themes", id: NEW, name: "New", look: look("new"), from: "mada", copyOf: "Mada" })],
    ];

    it.each(OPS)("%s: done, put back as it was, and not over what changed since", async (_, op) => {
      for (const s of [await live(data()), await store({ ...data(), "seen-design-draft": { kept: { config: design("kept"), theme: "mada", setupWhatsapp: "" }, work: { config: design("work") }, language: null } })]) {
        const isLive = (await whole(s)).shop.published;
        const on = isLive ? "design" : "draft";
        const saw = (await kinds(s)).values;
        const r = await did(s, op(await v(s, isLive ? "seen-storefront" : "seen-design-draft")));
        const after = (await kinds(s)).values;
        expect(after.themes).not.toEqual(saw.themes);
        /* never his unsaved work */
        expect(after.draft.work).toEqual(saw.draft.work);
        const left = Object.fromEntries(["themes", on].filter((k) => r.versions[k] && r.versions[k].from !== r.versions[k].to).map((k) => [k, r.versions[k].to]));
        const back = { op: "putBack", kind: "themes", id: "undo", v: left, to: Object.fromEntries(Object.keys(left).map((k) => [k, saw[k]])) };
        await did(s, back);
        expect((await kinds(s)).values).toEqual(saw);
        /* and once more after another change of the themes since */
        await did(s, { op: "rename", kind: "themes", id: COPY, was: "Mada copy", set: "Changed since" });
        await refused(s, back, 409, { result: "changed", kinds: expect.arrayContaining(["themes"]) });
      }
    });

    it("use: on a live store the design, for Diwan too; before it is live the kept draft, whose name and pages stay", async () => {
      const s = await live(data());
      const use = async (x: Store, key: "seen-storefront" | "seen-design-draft") => did(x, { op: "use", kind: "themes", id: "mada", v: await v(x, key), config: design("mada") });
      await use(s, "seen-storefront");
      expect((await whole(s)).shop.theme_id).toBe("mada");
      const identity = { name: "Kept", description: "", descriptionEn: "", color: "#112233", phone: "791234567" };
      const pages = pageChanges([page(50, "p")], []);
      const d = await store({ ...data(), "seen-design-draft": { kept: { config: design("kept"), identity, theme: "lamma", pages, setupWhatsapp: "+962790000000" }, work: { config: design("work") }, language: null } });
      await use(d, "seen-design-draft");
      const draft = await kept(d, "seen-design-draft");
      expect(draft.kept).toMatchObject({ identity, pages, setupWhatsapp: "+962790000000" });
      expect([nameOf(draft.kept.config), draft.kept.theme, nameOf(draft.work.config)]).toEqual(["mada", undefined, "work"]);
      expect(await text(d, "seen-storefront")).toBeNull();
    });

    it("sent at once with a Save of the design: one of them is kept, with its own theme", async () => {
      const s = await live(data());
      const at = await v(s, "seen-storefront");
      const rs = await Promise.all([post(s, { op: "use", kind: "themes", id: "mada", v: at, config: design("mada") }), post(s, await publish(s, { v: at, config: design("saved") }))]);
      expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
      const [t, d] = [await kept(s, "seen-themes"), (await kept(s, "seen-storefront")) as StorefrontConfig];
      expect([t.active, nameOf(d)]).toEqual(rs[0].status === 200 ? ["mada", "mada"] : [HIS, "saved"]);
    });

    it("ten of his own at most, also with two at once; a copy of a bought theme is no more his to delete than the theme", async () => {
      const nine = Array.from({ length: 9 }, (_, i) => mine(`mine-own${i}aaaa`, `T${i}`));
      const s = await live({ "seen-themes": themesNow({ custom: [...nine, mine(COPY, "Copy", "lamma")] }) });
      const add = (id: string) => post(s, { op: "add", kind: "themes", id, name: id, look: look(id) });
      const both = await Promise.all([add("mine-tenth111"), add("mine-tenth222")]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      expect((both.find((r) => r.status === 409) as Answer).body.result).toBe("limit");
      expect((await kept(s, "seen-themes")).custom).toHaveLength(11);
      const at = await v(s, "seen-storefront");
      await refused(s, { op: "remove", kind: "themes", id: COPY, v: at }, 400, { result: "invalid" });
    });

    it("a copy of a theme of Diwan's: kept while Bastah still has the theme, his to delete once it is gone", async () => {
      const id = `dw-${++n}`;
      await pool.query(`INSERT INTO catalog_themes (id, source, status, price, released_at) VALUES ($1, 'design', 'hidden', 5, now())`, [id]);
      const s = await live({ "seen-themes": themesNow({ custom: [mine(COPY, "Copy", id)] }) });
      const remove = { op: "remove", kind: "themes", id: COPY, v: await v(s, "seen-storefront") };
      await refused(s, remove, 400, { result: "invalid" });
      await pool.query(`DELETE FROM catalog_themes WHERE id = $1`, [id]);
      await did(s, remove);
      expect((await kept(s, "seen-themes")).custom).toEqual([]);
    });
  });

  describe("the draft", () => {
    it("Save before it can open: the design kept, his pages, his name and the theme for real; a live store has none", async () => {
      const s = await store({ "seen-setup": { ...SETUP, pickup: false } });
      const identity = { was: { name: "Olive", phone: SETUP.phone }, set: { name: "Olive & Co", phone: "123" } };
      await did(s, { op: "keep", kind: "draft", id: "kept", v: "", body: { config: design("kept"), identity }, pages: pageChanges([page(50, "p")], []), theme: "mada" });
      expect((await kept(s, "seen-design-draft")).kept).toMatchObject({ identity: { name: "Olive & Co", description: "", descriptionEn: "", color: "#112233", phone: "123", base: { name: "Olive & Co", phone: "791234567" } }, setupWhatsapp: "" });
      /* a number that is none waits in the draft */
      expect(await kept(s, "seen-setup")).toMatchObject({ name: "Olive & Co", phone: SETUP.phone });
      expect([(await kept(s, "seen-pages"))[0].id, (await kept(s, "seen-themes")).active]).toEqual([50, "mada"]);
      expect((await whole(s)).shop).toMatchObject({ published: false, theme_id: "mada" });
      const on = await live();
      await refused(on, { op: "keep", kind: "draft", id: "kept", v: "", body: { config: design("x") } }, 409, { result: "live" });
    });

    it("kept on one device: a publish of an older one from another is refused, and so is unsaved work after a publish", async () => {
      const s = await store();
      const older = await publish(s, { config: design("older") });
      await did(s, { op: "keep", kind: "draft", id: "kept", v: "", body: { config: design("newer") } });
      await refused(s, older, 409, { result: "changed", kinds: ["draft"] });
      expect(nameOf((await kept(s, "seen-design-draft")).kept.config)).toBe("newer");
      const l = await live();
      const late = await work(l, design("late"));
      await did(l, await publish(l));
      await refused(l, late, 409, { result: "changed", kinds: ["design"] });
    });

    it("the setup changed elsewhere since: kept or left unsaved, the draft takes nothing of it back", async () => {
      const s = await store();
      await pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-setup'`, [s.id, JSON.stringify({ ...(await kept(s, "seen-setup")), name: "New name", phone: "+962788888888" })]);
      await did(s, { op: "keep", kind: "draft", id: "kept", v: "", body: { config: design("k"), identity: { was: { color: "#112233" }, set: { color: "#445566" } } } });
      expect(await kept(s, "seen-setup")).toMatchObject({ name: "New name", phone: "+962788888888", color: "#445566" });
      await refused(s, { op: "keep", kind: "draft", id: "kept", v: await v(s, "seen-design-draft"), body: { config: design("k"), identity: { was: { name: "Olive" }, set: { name: "Mine" } } } }, 409, { result: "changed", kinds: ["setup"] });
    });

    const pic = async (s: Store) => {
      const r = await (await import("../media")).putMedia(pool, s.id, "design", new Uint8Array(await sharp(randomBytes(60 * 60 * 3), { raw: { width: 60, height: 60, channels: 3 } }).png().toBuffer()));
      if (!r.ok) throw new Error(r.problem);
      return r.id;
    };
    const withPicture = (id: string) => design("work", { pageBackground: { ...defaultConfig.pageBackground, kind: "image", media: media(id) } });

    it("a picture named only in his unsaved work, or his kept draft, stays; let go, it is cleared", async () => {
      const { sweepUnusedMedia } = await import("../media");
      const here = async (id: string) => (await pool.query(`SELECT 1 FROM media WHERE id = $1`, [id])).rowCount === 1;
      const old = (s: Store) => pool.query(`UPDATE media SET created_at = now() - interval '9 days', unused_since = unused_since - interval '9 days' WHERE account_id = $1`, [s.id]);
      const s = await live();
      const id = await pic(s);
      /* marked unused before the work named it: in use from then on */
      await pool.query(`UPDATE media SET unused_since = now() - interval '1 hour' WHERE id = $1`, [id]);
      await did(s, await work(s, withPicture(id)));
      expect((await pool.query(`SELECT unused_since, was_used FROM media WHERE id = $1`, [id])).rows[0]).toEqual({ unused_since: null, was_used: true });
      await old(s);
      await sweepUnusedMedia(pool, s.id);
      expect(await here(id)).toBe(true);
      await did(s, { op: "drop", kind: "draft", id: "work" });
      await sweepUnusedMedia(pool, s.id);
      await old(s);
      await sweepUnusedMedia(pool, s.id);
      expect(await here(id)).toBe(false);

      const d = await store();
      const [a, b] = [await pic(d), await pic(d)];
      await did(d, { op: "keep", kind: "draft", id: "kept", v: "", body: { config: withPicture(a) } });
      await did(d, await work(d, withPicture(b)));
      await sweepUnusedMedia(pool, d.id);
      await old(d);
      await sweepUnusedMedia(pool, d.id);
      expect([await here(a), await here(b)]).toEqual([true, true]);
    });

    it("a picture that is gone is said, once", async () => {
      const s = await live();
      const dead = "x".repeat(24);
      const op = await work(s, withPicture(dead));
      expect((await post(s, op)).body.gone).toEqual([dead]);
      expect((await post(s, { ...op, v: await v(s, "seen-design-draft"), body: { config: { ...withPicture(dead), texts: { ...defaultConfig.texts } } } })).body.gone).toBeUndefined();
      expect((await post(s, await publish(s, { config: withPicture(dead) }))).body.gone).toEqual([dead]);
    });

    it("the store's language: of a live design and his unsaved work, or alone before there is a design", async () => {
      const s = await live({ "seen-design-draft": { kept: null, work: { config: design("work") }, language: null } });
      const was = (await import("@/components/storeEnglish")).designLanguage((await kept(s, "seen-storefront")) as StorefrontConfig) ?? "ar";
      const set = was === "en" ? "both" : "en";
      await did(s, { op: "language", kind: "design", id: "main", was, set });
      expect((await kept(s, "seen-storefront")).header).toEqual((await kept(s, "seen-design-draft")).work.config.header);
      const none = await store();
      await did(none, { op: "language", kind: "design", id: "main", was: "ar", set: "en" });
      expect(await kept(none, "seen-design-draft")).toEqual({ kept: null, work: null, language: "en" });
    });
  });

  it("the setup's WhatsApp goes in a live store's footer, closed or open as it was", async () => {
    const s = await live({ "seen-setup": { ...SETUP, whatsapp: "+962781234567" } });
    await did(s, { op: "whatsapp", kind: "design", id: "main" });
    expect((await kept(s, "seen-storefront")).footer.whatsapp).toBe("+962 781234567");
    expect((await whole(s)).shop).toMatchObject({ published: true, paused: false });
  });

  it("a kind whose pages still save the old way is refused here, asked for or changed", async () => {
    const { SOON } = await import("@/components/store/kinds");
    const s = await live();
    (SOON as Kind[]).push("design", "draft", "pages", "themes", "themeFilters");
    try {
      await refused(s, await publish(s), 400, { result: "invalid" });
      await refused(s, { op: "set", kind: "themeFilters", id: "main", was: { hidden: false }, set: { hidden: true } }, 400, { result: "invalid" });
      expect(await kinds(s, "design,draft,pages,themes")).toEqual({ result: "invalid" });
    } finally {
      (SOON as Kind[]).length = 0;
    }
    await did(s, { op: "set", kind: "themeFilters", id: "main", was: { hidden: false }, set: { hidden: true } });
    expect(await text(s, "seen-theme-filters-hidden")).toBe("1");
  });
});
