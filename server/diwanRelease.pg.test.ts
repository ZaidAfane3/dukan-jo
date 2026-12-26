/* What staff release in Diwan (a pop-up, a page, a theme, an announcement started again, a developer's item, a courier's
   approval) is what their page showed them: changed by somebody else since, it is refused, and what takes a thing away
   from merchants never is. On a real Postgres; it writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL of a
   database on this computer whose name ends in _test:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_release_test npx vitest run server/diwanRelease.pg.test.ts */
import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type R = Record<string, any>;
/* what each page sends as the row it shows (its wordsOf / itemWords) */
const pick = (r: R, keys: string[]) => Object.fromEntries(keys.map((k) => [k, r[k]]));
const POPUP = ["template", "slots", "placement", "audience", "startsAt", "endsAt", "priority"];
const PAGE = ["slug", "titleEn", "titleAr", "summaryEn", "summaryAr", "bodyEn", "bodyAr", "inMenu", "sort", "audience"];

describe.skipIf(!ok)("releasing in Diwan what a colleague changed meanwhile", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  let cookie = "";
  let ipN = 0;
  const call = async (h: unknown, method: string, id: string | null, body?: unknown, query = "") => {
    const r = await (h as Handler)(
      new NextRequest(`http://${HOST}/api/diwan/x${query}`, {
        method,
        headers: { host: HOST, origin: `http://${HOST}`, cookie, "content-type": "application/json", "x-forwarded-for": `10.6.0.${++ipN % 250}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      { params: Promise.resolve(id === null ? {} : { id }) as Promise<Record<string, string>> },
    );
    return { status: r.status, body: (await r.json()) as R };
  };

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    const s = await pool.query(`INSERT INTO staff (email, name, role, password_hash) VALUES ($1, 'Staff', 'owner', 'none') RETURNING id`, [`rl${++n}@example.test`]);
    const res = NextResponse.json({});
    await (await import("./staff")).startStaffSession(res, new NextRequest(`http://${HOST}/`), String(s.rows[0].id), "none", true);
    cookie = res.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
  }, 60_000);

  it("a pop-up: its release and Start again", async () => {
    const { GET, POST } = await import("@/app/api/diwan/popups/route");
    const { PATCH } = await import("@/app/api/diwan/popups/[id]/route");
    const words = { template: "card", placement: "home", slots: { title: { en: "Offer checked", ar: "عرض" }, body: { en: "B", ar: "ن" } }, audience: { newStores: true }, startsAt: "2026-12-01T10:00:00.000Z", endsAt: null, priority: 0 };
    const id = (await call(POST, "POST", null, words)).body.id as string;
    const go = (body: object) => call(PATCH, "PATCH", id, body);
    const shown = async (view = "") => {
      const d = (await call(GET, "GET", null, undefined, view)).body;
      return (d.popups ?? d.rows).find((r: R) => r.id === id) as R;
    };
    const status = async () => (await pool.query(`SELECT status FROM popups WHERE id = $1`, [id])).rows[0].status;

    const a = await shown();
    const release = (r: R) => ({ status: "live", was: pick(r, POPUP), from: r.status });
    expect((await go({ ...words, slots: { ...words.slots, title: { en: "DRAFT 50% off everything?", ar: "عرض" } }, audience: { all: true }, was: pick(a, POPUP) })).status).toBe(200);
    expect(await go(release(a))).toMatchObject({ status: 409, body: { result: "changed", row: { titleEn: "DRAFT 50% off everything?", status: "draft" } } });
    expect(await status()).toBe("draft");
    /* read again, it goes; ended by the other one since, the first page's Release doesn't bring it back */
    const b = await shown();
    expect((await go(release(b))).status).toBe(200);
    expect((await go({ status: "ended", was: { any: "old" }, from: "draft" })).status).toBe(200);
    expect((await go(release({ ...(await shown("?view=past")), status: "draft" }))).body.result).toBe("changed");
    expect(await status()).toBe("ended");

    const past = await shown("?view=past");
    const again = (r: R) => ({ restart: true, endsAt: null, was: pick(r, POPUP) });
    expect((await go({ ...words, priority: 9, was: pick(past, POPUP) })).status).toBe(200);
    expect(await go(again(past))).toMatchObject({ status: 409, body: { result: "changed" } });
    expect(await status()).toBe("ended");
    expect((await go(again(await shown("?view=past")))).status).toBe(200);
    /* a page opened before this version */
    expect((await go({ status: "ended" })).status).toBe(200);
    expect((await go({ restart: true, endsAt: null })).status).toBe(200);
    expect((await go({ status: "ended" })).status).toBe(200);
    expect((await go({ status: "live" })).status).toBe(200);
    /* a release and an edit at the same moment: never the words nobody saw */
    const c = (await call(POST, "POST", null, words)).body.row as R;
    const both = await Promise.all([
      call(PATCH, "PATCH", c.id, release(c)),
      call(PATCH, "PATCH", c.id, { ...words, priority: 3, was: pick(c, POPUP) }),
    ]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    await pool.query(`DELETE FROM popups WHERE id = ANY($1)`, [[id, c.id]]);
  });

  it("a page: publishing and Show again", async () => {
    const { GET, POST } = await import("@/app/api/diwan/pages/route");
    const { PATCH } = await import("@/app/api/diwan/pages/[id]/route");
    const words = { slug: `r-${++n}`, titleEn: "T", titleAr: "ع", summaryEn: "", summaryAr: "", bodyEn: "ready", bodyAr: "جاهز", inMenu: false, sort: 100, audience: { all: true } };
    const id = (await call(POST, "POST", null, words)).body.id as string;
    const go = (body: object) => call(PATCH, "PATCH", id, body);
    const shown = async () => (await call(GET, "GET", null)).body.pages.find((r: R) => r.id === id) as R;
    const live = (r: R) => ({ status: "live", was: pick(r, PAGE), from: r.status });
    const now = async () => (await pool.query(`SELECT status, body_en FROM dukkan_pages WHERE id = $1`, [id])).rows[0];

    const a = await shown();
    expect((await go({ bodyEn: "half-written, prices wrong", was: pick(a, PAGE) })).status).toBe(200);
    expect(await go(live(a))).toMatchObject({ status: 409, body: { result: "changed", row: { bodyEn: "half-written, prices wrong" } } });
    expect(await now()).toMatchObject({ status: "draft" });
    expect((await go({ bodyEn: "ready", was: pick(await shown(), PAGE) })).status).toBe(200);
    expect((await go(live(await shown()))).status).toBe(200);
    /* the same press sent again: it is live with the words he saw */
    expect((await go(live(a))).status).toBe(200);
    /* Hide always goes through, whatever the page showed; a page hidden meanwhile is not published by the older list */
    expect((await go({ status: "hidden", was: { bodyEn: "old" }, from: "draft" })).status).toBe(200);
    expect((await go(live(a))).body.result).toBe("changed");
    const hidden = await shown();
    expect((await go({ bodyEn: "second try", was: pick(hidden, PAGE) })).status).toBe(200);
    expect(await go(live(hidden))).toMatchObject({ status: 409, body: { result: "changed" } });
    expect(await now()).toEqual({ status: "hidden", body_en: "second try" });
    expect((await go({ status: "draft", was: pick(hidden, PAGE), from: "hidden" })).status).toBe(200);
    expect((await go({ status: "live" })).status).toBe(200);
    await pool.query(`DELETE FROM dukkan_pages WHERE id = $1`, [id]);
  });

  it("an announcement started again", async () => {
    const { GET, POST } = await import("@/app/api/diwan/announcements/route");
    const { PUT, PATCH } = await import("@/app/api/diwan/announcements/[id]/route");
    /* the longest words both ways fit in what the page sends */
    const form = { titleEn: "Hello", titleAr: "مرحبًا", bodyEn: "x".repeat(900), bodyAr: "ن".repeat(900), audience: { all: true }, banner: true, startsAt: "2026-12-01T10:00:00.000Z", endsAt: null };
    const id = (await call(POST, "POST", null, form)).body.id as string;
    expect((await call(PATCH, "PATCH", id, { end: true, was: { any: "old" } })).status).toBe(200);
    const shown = async () => (await call(GET, "GET", null, undefined, "?view=past")).body.rows.find((r: R) => r.id === id) as R;
    const was = (r: R) => ({ draft: r.status === "draft", ...pick(r, ["titleEn", "titleAr", "bodyEn", "bodyAr", "audience", "banner", "startsAt", "endsAt"]) });
    const a = await shown();
    expect((await call(PUT, "PUT", id, { ...form, titleEn: "Not ready", startsAt: a.startsAt, endsAt: a.endsAt, was: was(a) })).status).toBe(200);
    expect(await call(PATCH, "PATCH", id, { restart: true, endsAt: null, was: was(a) })).toMatchObject({ status: 409, body: { result: "changed", row: { titleEn: "Not ready", status: "ended" } } });
    expect((await call(PATCH, "PATCH", id, { restart: true, endsAt: null, was: was(await shown()) })).status).toBe(200);
    expect((await call(PATCH, "PATCH", id, { end: true })).status).toBe(200);
    expect((await call(PATCH, "PATCH", id, { restart: true, endsAt: null })).status).toBe(200);
    await pool.query(`DELETE FROM announcements WHERE id = $1`, [id]);
  });

  it("a developer's item: approved and put live as it was read", async () => {
    const { GET } = await import("@/app/api/diwan/marketplace/route");
    const { PATCH } = await import("@/app/api/diwan/marketplace/items/[id]/route");
    const id = String((await pool.query(`INSERT INTO marketplace_items (kind, key, name, price, status) VALUES ('theme', $1, 'Item', 5, 'checking') RETURNING id`, [`rel-${++n}`])).rows[0].id);
    const go = (body: object) => call(PATCH, "PATCH", id, body);
    const shown = async () => (await call(GET, "GET", null)).body.items.find((r: R) => r.id === id) as R;
    const words = (r: R) => pick(r, ["name", "description", "price", "version", "developerId"]);
    const step = (r: R, status: string) => ({ status, note: "", from: r.status, was: words(r) });
    const read = await shown();
    expect((await go({ ...words(read), price: 50, version: "2.0", was: words(read) })).status).toBe(200);
    expect(await go(step(read, "approved"))).toMatchObject({ status: 409, body: { result: "changed", now: { price: 50, version: "2.0" } } });
    expect((await go(step(await shown(), "approved"))).status).toBe(200);
    const approved = await shown();
    expect((await go({ ...words(approved), price: 70, was: words(approved) })).status).toBe(200);
    expect((await go(step(approved, "live"))).status).toBe(409);
    expect((await go(step(await shown(), "live"))).status).toBe(200);
    /* taken down whatever changed; a page opened before this version */
    expect((await go({ status: "removed", note: "", from: "live", was: words(read) })).status).toBe(200);
    expect((await go({ status: "live", note: "", from: "removed" })).status).toBe(200);
    await pool.query(`DELETE FROM marketplace_items WHERE id = $1`, [id]);
  });

  it("a courier's proof is approved for the phone the card showed", async () => {
    const { GET } = await import("@/app/api/diwan/documents/route");
    const { POST } = await import("@/app/api/diwan/documents/[id]/route");
    const { courierApproved, handOverProofs } = await import("./courierProof");
    const { seal } = await import("./crypto");
    const [one, two] = ["+962790000001", "+962790000002"];
    const k = ++n;
    const shop = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`rl${k}@shop.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name) VALUES ($1, 'S') ON CONFLICT (account_id) DO NOTHING`, [shop]);
    const add = async (phone: string | null) => String((await pool.query(`INSERT INTO documents (account_id, kind, name, partner_phone) VALUES ($1, 'courier_proof', 'a.pdf', $2) RETURNING public_id`, [shop, seal(phone)])).rows[0].public_id);
    const shown = async (id: string, status = "waiting") => (await call(GET, "GET", null, undefined, `?shop=${shop}&status=${status}`)).body.rows.find((r: R) => r.id === id) as R;
    const review = (r: R, status = "approved") => call(POST, "POST", r.id, { status, note: status === "rejected" ? "Not clear" : "", from: r.status, courierPhone: r.courierPhone });

    const card = await shown(await add(one));
    /* the merchant's setup save with another courier (server/store/rules/setup.ts handOver) */
    await handOverProofs(pool, shop, two, one);
    expect(await review(card)).toEqual({ status: 409, body: { result: "courier-changed" } });
    expect(await courierApproved(pool, shop, two)).toBe(false);
    const read = await shown(card.id);
    expect(read).toMatchObject({ status: "waiting", courierPhone: two });
    expect((await review(read)).status).toBe(200);
    expect(await courierApproved(pool, shop, two)).toBe(true);
    expect(await courierApproved(pool, shop, one)).toBe(false);

    /* rejected, then approved after all; the approved one's phone is its approval's */
    const other = await shown(await add("0790000003"));
    expect((await review(other, "rejected")).status).toBe(200);
    expect((await review(await shown(other.id, "rejected"))).status).toBe(200);
    /* a card that showed no phone; and a page opened before this version */
    const none = await shown(await add(null));
    expect(none.courierPhone).toBe("");
    await handOverProofs(pool, shop, two, one);
    expect((await review(none)).body.result).toBe("courier-changed");
    expect((await call(POST, "POST", none.id, { status: "approved", note: "", from: "waiting" })).status).toBe(200);
  });
});
